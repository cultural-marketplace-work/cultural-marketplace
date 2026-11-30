import ArtisanRegistrationForm from '@/components/ArtisanRegistrationForm';
import { getSettings, listArtisanUiTranslations } from '@/lib/db';

export default async function ArtisanRegisterPage() {
  const [messages, settings] = await Promise.all([
    listArtisanUiTranslations('ceb'),
    getSettings(),
  ]);
  return (
    <ArtisanRegistrationForm
      messages={messages}
      termsAndConditions={settings.terms_conditions ?? ''}
      privacyPolicy={settings.privacy_policy ?? ''}
    />
  );
}
