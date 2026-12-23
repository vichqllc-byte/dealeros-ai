import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AuthForm, Resume } from '@/components/app/auth';
import { VerdictSticker } from '@/components/app/verdict-sticker';
import { evaluateDeal } from '@/lib/acquisition/deal-math';
import { getSession } from '@/lib/auth/session';
import { isEmailConfigured } from '@/lib/email/mailer';
import { REFRESH_TOKEN_COOKIE } from '@/lib/security/cookies';

const EXAMPLE_COSTS = { repairCost: 450, transportCost: 150, auctionFees: 400 };

/** Only ever send someone to a page on this site. */
const safeNext = (value?: string) => (value && /^\/(dealer|vendor|admin)(\/[\w\-/]*)?$/.test(value) ? value : '/dealer');

export default async function HomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await getSession();
  if (session) redirect(session.role === 'VENDOR_MANAGER' ? '/vendor' : '/dealer');

  const next = safeNext((await searchParams).next);
  const example = evaluateDeal({ resalePrice: 4200, price: 1400, targetRoi: 0.5, ...EXAMPLE_COSTS });
  const page = (
    <main className="min-h-screen bg-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(420px,500px)]">
      <div className="mx-auto w-full max-w-[720px] px-5 pb-8 pt-7 text-white sm:px-10 lg:py-12">
        <p className="text-xl font-extrabold text-gold" style={{ fontStretch: '115%' }}>DealerOS AI</p>
        <h1 className="mt-8 max-w-[14ch] text-[40px] font-extrabold leading-[1.02] sm:text-[60px] lg:mt-14" style={{ fontStretch: '88%', wordSpacing: '0.06em' }}>Know your max bid before you raise your hand.</h1>
        <p className="mt-5 max-w-[48ch] text-lg text-[#c9ccd1]">Enter the VIN and the bid. See the most you can pay and still make your profit. Then track the car through repair, the ad and the sale.</p>
        <div className="mt-8 hidden max-w-[440px] lg:block">
          <p className="mb-2 text-sm text-[#a9adb5]">Example: a car at auction for $1,400</p>
          <div className="rounded-lg ring-1 ring-[#33363c]"><VerdictSticker deal={{ ...example, ...EXAMPLE_COSTS, resaleIsEstimate: false, runAndDrive: true, insuranceSeller: true }} /></div>
        </div>
      </div>
      <div className="flex items-center bg-white px-5 py-8 sm:px-10"><div className="mx-auto w-full max-w-[400px]"><AuthForm next={next} emailReady={isEmailConfigured()} /></div></div>
    </main>
  );
  return (await cookies()).has(REFRESH_TOKEN_COOKIE) ? <Resume next={next}>{page}</Resume> : page;
}
