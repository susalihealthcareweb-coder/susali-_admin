// WhatsApp alerts. Two providers, picked by the environment:
//   Meta WhatsApp Cloud API (direct, preferred): META_WA_TOKEN + META_WA_PHONE_NUMBER_ID
//   MSG91:                                       MSG91_AUTH_KEY + MSG91_WHATSAPP_NUMBER
// WHATSAPP_PROVIDER=meta|msg91 forces one. With neither set, development logs
// the message to the console ("simulated") and production skips WhatsApp.
// Every message is an approved template (see the template guide); variables are
// filled in order as {{1}}, {{2}}…
import { msg91SendWhatsApp } from "./msg91";

const isDev = () => process.env.NODE_ENV !== "production";
const metaReady = () => Boolean(process.env.META_WA_TOKEN && process.env.META_WA_PHONE_NUMBER_ID);
const msg91Ready = () => Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_WHATSAPP_NUMBER);

export function whatsappProvider() {
  const forced = (process.env.WHATSAPP_PROVIDER || "").toLowerCase();
  if (forced === "meta") return metaReady() ? "meta" : null;
  if (forced === "msg91") return msg91Ready() ? "msg91" : null;
  if (metaReady()) return "meta";
  if (msg91Ready()) return "msg91";
  return null;
}

// Whether WhatsApp alerts should be queued at all.
export const whatsappEnabled = () => Boolean(whatsappProvider()) || (isDev() && !process.env.MSG91_AUTH_KEY);

const intl = (mobile) => {
  const d = String(mobile || "").replace(/\D/g, "");
  return d.length === 10 ? "91" + d : d;
};

// Meta rejects template values that are empty or contain new lines, tabs or more
// than four spaces in a row.
const cleanValue = (v) => {
  const s = String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return s || "-";
};

async function metaSend({ to, templateName, variables }) {
  const version = process.env.META_WA_API_VERSION || "v23.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.META_WA_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.META_WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: intl(to),
      type: "template",
      template: {
        name: templateName,
        language: { code: process.env.META_WA_TEMPLATE_LANGUAGE || "en" },
        components: variables.length ? [{ type: "body", parameters: variables.map((v) => ({ type: "text", text: cleanValue(v) })) }] : [],
      },
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(`WhatsApp (Meta) ${e.code || res.status}: ${e.error_data?.details || e.message || "send failed"}`);
  }
  return json.messages?.[0]?.id || "sent";
}

// Sends one approved template. Returns a provider message id (or "simulated").
export async function sendWhatsApp({ to, templateName, variables = [] }) {
  const provider = whatsappProvider();
  if (provider === "meta") return metaSend({ to, templateName, variables });
  if (provider === "msg91") return msg91SendWhatsApp({ to, templateName, variables });
  if (isDev()) {
    console.log(`[dev] WhatsApp to ${to} (${templateName}):`, variables.join(" | "));
    return "simulated";
  }
  throw new Error("WhatsApp is not configured");
}
