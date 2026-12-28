import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import CompanyInfo, { COMPANY } from "@/components/CompanyInfo";

export const metadata = { title: "Terms and conditions" };

const CONTACT = process.env.PRIVACY_CONTACT_EMAIL || "privacy@susali.in";
const SUPPORT = process.env.SUPPORT_CONTACT_EMAIL || "support@susali.in";
const H2 = ({ children }) => <h2 className="font-display text-2xl font-bold text-brand-900">{children}</h2>;

// Terms of use for the SUSALI website and mobile apps (linked from the apps and stores).
export default function Terms() {
  return (
    <LegalPage title="Terms and conditions" updated="28 December 2026">
      <p>These terms govern your use of the SUSALI website at susalihealthcareservices.in and the SUSALI mobile app for Android and iPhone (together, the &ldquo;Service&rdquo;), provided by <b>{COMPANY.legalName}</b> (&ldquo;SUSALI&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account, signing in or using the Service, you agree to these terms and to our <Link className="link" href="/privacy">Privacy policy</Link>. If you do not agree, do not use the Service.</p>

      <H2>1. What SUSALI does</H2>
      <p>SUSALI coordinates hospital referrals for employees of companies registered with SUSALI and their families. It lets you raise a referral, upload your referral letter, follow its verification and forwarding to a partner hospital, and keep your prescriptions, reports and bills in one place. Staff, Cluster Managers and partner hospitals use the Service to verify and process referrals.</p>

      <H2>2. Our role: a bridge between patients and hospitals</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li>SUSALI is only a bridge between the patient and the hospital. We coordinate referrals and share information between them.</li>
        <li>We are not a hospital, clinic or doctor. Hospitals and their doctors, nurses and staff are independent of SUSALI. They are not our employees or agents, and we are not part of any hospital.</li>
        <li>We do not provide medical advice, diagnosis, treatment, surgery, medicines or nursing care.</li>
        <li>All treatment, medical decisions and their results are the sole responsibility of the treating hospital and its doctors. To the extent the law allows, SUSALI is not responsible for the quality, delay, refusal, cost or outcome of any treatment, or for any medical negligence by a hospital or doctor.</li>
        <li>Forwarding a referral to a hospital is not a guarantee of admission, treatment or results. The choice to accept treatment is between the patient and the hospital.</li>
        <li>Questions or complaints about treatment should be raised with the hospital. We may help you contact them, but this does not make us responsible for the treatment.</li>
        <li><b>Do not use SUSALI in an emergency.</b> Call 108 or 112, or go to the nearest hospital straight away.</li>
      </ul>

      <H2>3. Who can use it</H2>
      <p>Employee accounts are for adults (18 or over) who are employees of a company registered with SUSALI. Your registration may be checked and approved by your employer&apos;s Cluster Manager. You may add family members covered by your employer&apos;s arrangement. If you add a child, you confirm you are their parent or lawful guardian; if you add another adult, you confirm they have agreed. Staff and hospital accounts are created by SUSALI for authorised people only.</p>

      <H2>4. Your account</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Keep your sign-in codes and password private. Do not share them or let anyone else use your account.</li>
        <li>You are responsible for activity under your account. Tell us at once at <a className="link" href={`mailto:${SUPPORT}`}>{SUPPORT}</a> if you think someone else has used it.</li>
        <li>We may suspend or close an account that breaks these terms, is used fraudulently, or is no longer linked to a registered company.</li>
      </ul>

      <H2>5. What you agree to</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Give true and complete information, and upload only genuine documents that belong to you or a family member on your card.</li>
        <li>Not use the Service for anyone who is not entitled to it, or to obtain treatment or benefits you are not entitled to.</li>
        <li>Not upload anything unlawful, harmful or infected with malware, and not try to access data that is not yours.</li>
        <li>Not copy, resell, disrupt, reverse engineer or overload the Service, or get around its security.</li>
        <li>Staff and hospital users also agree to keep patient information confidential and to use it only to process referrals.</li>
      </ul>
      <p>Submitting false or forged documents may lead to the referral being rejected, your account being closed, your employer being informed, and action under the law.</p>

      <H2>6. Referrals, hospitals and costs</H2>
      <p>Each referral is checked by the SUSALI verification team before it is forwarded. We may ask for more details, or reject a referral that is incomplete or not eligible. A partner hospital may accept or decline a referral based on its own capacity and medical judgement. Charges for treatment are governed by the arrangement between you, your employer and the hospital; SUSALI is not responsible for hospital charges or for what your employer covers.</p>

      <H2>7. Messages we send</H2>
      <p>By using the Service you agree to receive service messages about your account and referrals by WhatsApp, SMS and email, such as sign-in codes and status updates. These are not marketing messages.</p>

      <H2>8. Availability</H2>
      <p>We work to keep the Service available and accurate, but it is provided &ldquo;as is&rdquo; and may sometimes be unavailable for maintenance or reasons outside our control. We may change, improve or withdraw features. Keep your own copies of important documents, such as your original referral letter.</p>

      <H2>9. Intellectual property</H2>
      <p>The SUSALI name, logo, apps and website belong to {COMPANY.legalName}. You may use them only to use the Service as intended. Documents you upload remain yours; you allow us to store, process and share them only as described in the Privacy policy.</p>

      <H2>10. Limitation of liability</H2>
      <p>To the extent the law allows, SUSALI is not liable for medical outcomes, for decisions or acts of hospitals, doctors or employers, for indirect or consequential losses, or for losses caused by information you gave that was wrong or incomplete. Nothing in these terms limits any liability that cannot be limited under Indian law.</p>

      <H2>11. Closing your account</H2>
      <p>You can stop using the Service and ask us to delete your account at any time; see <Link className="link" href="/account-deletion">how to delete your account</Link>. Records we must keep by law are kept as described in the Privacy policy.</p>

      <H2>12. Changes to these terms</H2>
      <p>We may update these terms. We will change the date at the top and, for significant changes, tell you in the app or by message. Continuing to use the Service after a change means you accept the updated terms.</p>

      <H2>13. Law and disputes</H2>
      <p>These terms are governed by the laws of India. The courts at Vijayawada, Andhra Pradesh, have jurisdiction over any dispute, subject to any rights you have under consumer protection law.</p>

      <H2>14. Contact</H2>
      <p>Questions about these terms: <a className="link" href={`mailto:${SUPPORT}`}>{SUPPORT}</a>. Privacy and grievances: <a className="link" href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
      <CompanyInfo className="mt-2" />
    </LegalPage>
  );
}
