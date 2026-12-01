import { ComingSoon } from '@/components/coming-soon';

export const metadata = {
  title: 'Clinical Lab - Coming Soon | Spotlight Local',
  description: 'Wearable-informed local insights are coming to Spotlight Local.',
};

export default function ClinicalPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <ComingSoon
        title="The Clinical Lab is taking a breather"
        body="We are rebuilding the wearable layer around opt-in, anonymized signals. The lab, the Connectome and biometric dashboards will return once that foundation is ready."
        bullet="Your existing data stays private and untouched."
      />
    </div>
  );
}
