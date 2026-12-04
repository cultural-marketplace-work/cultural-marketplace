import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import {
  getArtisan,
  getUnreadArtisanMessageCount,
  getUnreadNotificationCount,
  listArtisanUiTranslations,
} from '@/lib/db';
import PortalSidebar, { type NavSection } from '@/components/PortalSidebar';
import { ArtisanLanguageProvider } from '@/components/ArtisanLanguageProvider';

export const dynamic = 'force-dynamic';

const SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { href: '/artisan/dashboard', label: 'Artisan Dashboard', icon: 'home' },
      { href: '/artisan/analytics', label: 'Statistics', icon: 'chart' },
    ],
  },
  {
    title: 'Traditional Crafting',
    items: [
      { href: '/artisan/products', label: 'Creations', icon: 'package' },
      { href: '/artisan/products/new', label: 'Add New Craft', icon: 'tags' },
      { href: '/artisan/experiences', label: 'Workshops & Experiences', icon: 'calendar' },
    ],
  },
  {
    title: 'Orders & Delivery',
    items: [
      { href: '/artisan/orders', label: 'Orders', icon: 'receipt' },
      { href: '/artisan/shipments', label: 'Shipments (J&T)', icon: 'truck' },
      { href: '/artisan/bookings', label: 'Workshop Bookings', icon: 'ticket' },
    ],
  },
  {
    title: 'Community',
    items: [
      { href: '/artisan/messages', label: 'Messages', icon: 'message' },
      { href: '/artisan/reviews', label: 'Reviews', icon: 'star' },
      { href: '/artisan/notifications', label: 'Notifications', icon: 'radio' },
    ],
  },
  {
    title: 'Identity',
    items: [
      { href: '/artisan/profile', label: 'Profile', icon: 'user' },
      { href: '/artisan-verification', label: 'Verify as an artisan', icon: 'shield' },
    ],
  },
];

export default async function ArtisanLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.role !== 'artisan') redirect('/auth/login?next=/artisan/dashboard');
  const artisan = await getArtisan(session.id);
  const isVerified = artisan?.verification_status === 'approved';
  const verificationSubmitted = artisan?.application_submitted === true;
  const language = artisan?.preferred_language ?? 'en';
  const messages = await listArtisanUiTranslations(language);
  const [unreadMessages, unreadNotifications] = await Promise.all([
    isVerified ? getUnreadArtisanMessageCount(session.id) : Promise.resolve(0),
    getUnreadNotificationCount(session.id, 'artisan'),
  ]);
  const sections = SECTIONS.map((section) => ({
    ...section,
    items: section.items.map((item) => ({
      ...item,
      disabled: item.href === '/artisan-verification'
        ? isVerified || verificationSubmitted
        : !isVerified && !['/artisan/dashboard', '/artisan/profile', '/artisan/notifications'].includes(item.href),
      badge: item.href === '/artisan/messages'
        ? unreadMessages
        : item.href === '/artisan/notifications'
          ? unreadNotifications
          : undefined,
    })),
  }));

  return (
    <div className="flex min-h-screen flex-col md:flex-row bg-canvas">
      <ArtisanLanguageProvider language={language} messages={messages}>
        <PortalSidebar
          sections={sections}
          portalHome="/artisan/dashboard"
          portalLabel="Artisan Dashboard"
          userName={artisan?.name ?? session.name}
          userAvatar={artisan?.profile_picture ?? null}
          backLabel="Browse the Marketplace"
        />
        <main className="min-w-0 flex-1 bg-canvas p-4 md:p-8 print:p-0">{children}</main>
      </ArtisanLanguageProvider>
    </div>
  );
}
