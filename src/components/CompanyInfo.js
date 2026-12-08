// SUSALI's registered company details, exactly as on the GST certificate.
// Shown on public pages so Meta business verification can match the website.
export const COMPANY = {
  legalName: "Susali Health Care Services Private Limited",
  address: "1st Floor, D.No.13-57, Sri Pragathi Nilayam, 1st Road, Pinnamaneni Teachers Colony, Kanuru, Vijayawada, Andhra Pradesh 520007, India",
  gstin: "37ABVCS1369P1Z7",
};

export default function CompanyInfo({ className = "" }) {
  return (
    <address className={`not-italic text-xs leading-relaxed text-slate-500 ${className}`}>
      <span className="font-semibold text-slate-600">{COMPANY.legalName}</span>
      <br />
      {COMPANY.address}
      <br />
      GSTIN: {COMPANY.gstin}
    </address>
  );
}
