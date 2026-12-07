import Link from "next/link";
import Image from "next/image";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#faf6ef] px-4 text-center">
      <div className="max-w-sm">
        <Image src="/brand/emblem.png" alt="SUSALI" width={72} height={72} className="mx-auto" />
        <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-amber-700">Page not found</p>
        <h1 className="mt-2 text-3xl text-brand-900">This page doesn&apos;t exist</h1>
        <p className="mt-3 text-sm text-slate-600">The link may be old or mistyped. Your referrals and records are safe.</p>
        {/* Plain link: preloading "/" (which redirects signed-in people) made the page reload. */}
        <Link href="/" prefetch={false} className="btn-primary mt-6 inline-flex">Go to SUSALI home</Link>
      </div>
    </main>
  );
}
