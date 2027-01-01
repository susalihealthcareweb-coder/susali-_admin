import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import CompanyInfo, { COMPANY } from "@/components/CompanyInfo";

export const metadata = { title: "Privacy policy" };

const CONTACT = process.env.PRIVACY_CONTACT_EMAIL || "privacy@susali.in";
const H2 = ({ children }) => <h2 className="font-display text-2xl font-bold text-brand-900">{children}</h2>;

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="1 January 2027">
      <p>This policy is published by <b>{COMPANY.legalName}</b> (&ldquo;SUSALI&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). It covers the SUSALI website at susalihealthcareservices.in and the SUSALI mobile app for Android and iPhone (together, the &ldquo;Service&rdquo;). The Service helps company employees and their families move from a dispensary referral to hospital treatment and back. This policy explains what personal data we collect, why, who sees it, how long we keep it, and your rights under India&apos;s Digital Personal Data Protection Act, 2023 (&ldquo;DPDP Act&rdquo;) and the Information Technology Act, 2000. By using the Service you also agree to our <Link className="link" href="/terms">Terms and conditions</Link>.</p>

      <H2>What we collect</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li><b>Employee details</b>, provided by your company or your Cluster Manager, or by you when you register: name, employee ID, company, mobile number, email, gender, date of birth, blood group, department, designation, address, emergency contact and, optionally, the last 4 digits of your Aadhaar.</li>
        <li><b>Family members</b> you add to your card: name, relation, gender, date of birth, blood group and an optional mobile number.</li>
        <li><b>Referral and health information</b>: dispensary and superintendent hospital details, referral letter number, hospital and department, the reason for referral, visit and treatment details, bills, and documents such as referral letters, prescriptions, lab reports and scans.</li>
        <li><b>Photos and files</b> you choose to upload with your camera or from your device.</li>
        <li><b>Location</b>: only for Cluster Managers, and only at the moment they log a company visit. We do not track employees&apos; location.</li>
        <li><b>Staff and hospital users</b>: name, work email, mobile, role and the hospital or cluster they work for.</li>
        <li><b>Technical data</b>: sign-in times, IP address, device and browser type, and the actions taken in the Service, kept in an audit log to protect your account and your records.</li>
      </ul>
      <p>We do not collect payment card details, contacts from your phone or your browsing activity on other sites, and we do not use advertising or tracking cookies. The website uses only the cookies needed to keep you signed in.</p>

      <H2>Why we use it</H2>
      <p>Only to provide the Service: to verify a referral, send it to the right hospital, let the hospital confirm your visit and upload your reports, show you the progress and your records, send you updates by WhatsApp, SMS and email, prevent misuse, and meet our legal duties. We process your data on the basis of your consent, which you give when you register or first sign in, and where the law allows it for providing the Service you asked for. We do not sell your data and we do not use it for advertising.</p>

      <H2>Who can see it</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li><b>You</b>: your own profile, family members, referrals and documents.</li>
        <li><b>The SUSALI verification team and administrators</b>: to verify and manage referrals.</li>
        <li><b>The hospital</b> a referral is forwarded to: only that referral, from the moment it is forwarded.</li>
        <li><b>Your Cluster Manager</b>: your name, employee ID and company, your mobile number while your registration is being approved, and for your referrals the patient&apos;s name and relation to you, the urgency, the status and the hospital. If they raise a referral for you, they also see the referral details they enter and the letters they upload. They do not see your diagnosis, treatment notes, bills or hospital reports.</li>
        <li><b>Service providers</b> who process data on our behalf, only to provide their service to us: cloud hosting (Vercel), database (MongoDB Atlas), file storage (Cloudflare R2), WhatsApp messaging (Meta Platforms), SMS and one-time codes (MSG91), and email delivery. Some of these providers may store or process data outside India, with safeguards required by law.</li>
        <li><b>Authorities</b>, only when the law requires us to share information.</li>
      </ul>
      <p>Every view or download of a medical document is recorded.</p>

      <H2>Our role and the hospital&apos;s role</H2>
      <p>SUSALI is a bridge between the patient and the hospital. We are not a hospital and do not provide treatment. We share your referral details with the hospital your referral is forwarded to, so it can treat you. The hospital is responsible for your treatment and for the medical records it creates and keeps, under its own privacy practices. SUSALI remains responsible for protecting the personal data we hold in our Service.</p>

      <H2>Children and family members</H2>
      <p>Accounts are for adult employees. If you add a family member who is under 18, you confirm that you are their parent or lawful guardian and consent to us processing their data for their referrals. If you add another adult, you confirm they have agreed to it.</p>

      <H2>Security</H2>
      <p>Data is sent over encrypted (HTTPS) connections and stored in access-controlled databases and private file storage. Each person sees only what their role allows. Documents open only through links that expire after 10 minutes. Passwords are stored as one-way hashes, and sign-in codes expire after a short time. No system is perfectly secure; if a breach affects your personal data we will inform you and the Data Protection Board of India as the law requires.</p>

      <H2>How long we keep it</H2>
      <p>We keep referral and treatment records for as long as needed to provide the Service and to meet legal, audit and medical record-keeping duties. When you ask us to delete your account, we delete your profile and contact details. If you have past referrals, we keep the referral record with your name and contact details removed, and the letters and reports in it. Those files are not edited, so they may still show your name; only people with permission can open them. See <Link className="link" href="/account-deletion">how to delete your account</Link>.</p>

      <H2>Your rights</H2>
      <ul className="list-disc space-y-1 pl-6">
        <li>See a summary of the personal data we hold about you and who it was shared with.</li>
        <li>Correct or update your details. In the app you can change your email, address, emergency contact and family members; ask us to correct anything else.</li>
        <li>Withdraw your consent and ask us to delete your account and personal data. Withdrawing consent means we can no longer manage referrals for you.</li>
        <li>Nominate another person to exercise these rights if you die or become unable to.</li>
        <li>Raise a grievance with our Grievance Officer, and if you are not satisfied, complain to the Data Protection Board of India.</li>
      </ul>

      <H2>Changes to this policy</H2>
      <p>We may update this policy. We will change the date at the top and, for significant changes, tell you in the app or by message before they take effect.</p>

      <H2>Contact and Grievance Officer</H2>
      <p>Grievance Officer, {COMPANY.legalName} · <a className="link" href={`mailto:${CONTACT}`}>{CONTACT}</a>. We acknowledge grievances within 48 hours and aim to resolve them within 30 days.</p>
      <CompanyInfo className="mt-2" />
    </LegalPage>
  );
}
