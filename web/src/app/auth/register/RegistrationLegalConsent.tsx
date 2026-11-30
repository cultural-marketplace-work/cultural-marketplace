'use client';

import { useRef, useState } from 'react';
import { X } from 'lucide-react';

const DEFAULT_PRIVACY_POLICY = `# PRIVACY POLICY
**Cultural Marketplace: An Online Platform for Agusan del Sur’s Indigenous Crafts and Experiences**

**Effective Date:** [Insert Date]
**Last Updated:** [Insert Date]

## 1. Introduction
Welcome to the Cultural Marketplace. We value your privacy and are committed to protecting your personal information when you access and use our platform.

This Privacy Policy explains how we collect, use, store, protect, and manage your personal information when you create an account, purchase Indigenous products, offer crafts for sale, book cultural experiences, or use other platform services.

By creating an account and using the Cultural Marketplace, you acknowledge that you have read this Privacy Policy.

## 2. Information We Collect
We collect information necessary to provide and maintain the services of the Cultural Marketplace.

### 2.1 Personal Information
Depending on your account type and activities, we may collect:

- Full name
- Email address
- Contact number
- Date of birth, when required for verification
- Residential address
- Province, municipality, barangay, and other address details
- Account username and password
- Profile photograph

### 2.2 Artisan Verification Information
For individuals applying for an Artisan Account, we may collect additional information to assess their application, including:

- Government-issued identification documents
- Identification details extracted from submitted documents
- Photographs or videos showing craft production
- Photographs and details of handmade products
- Information about craft-making activities and cultural background
- Other supporting documents voluntarily submitted for application assessment

These details are used for platform-level artisan application assessment. Approval by the Cultural Marketplace does not constitute official recognition or certification by the National Commission on Indigenous Peoples (NCIP) or any government agency.

### 2.3 Product and Cultural Experience Information
For artisans who offer products and cultural experiences, we may collect:

- Product names, descriptions, prices, and quantities
- Product photographs and videos
- Materials used and cultural significance
- Product variations and available stocks
- Workshop descriptions and schedules
- Workshop locations and addresses
- Participant requirements and materials
- Booking and attendance information

### 2.4 Transaction and Booking Information
When you purchase products or book cultural experiences, we may collect:

- Order details
- Purchased products and quantities
- Booking dates and participant information
- Delivery and shipping addresses
- Payment confirmation and transaction references
- Order and booking status
- Customer reviews and feedback

We do not intend to collect complete payment card passwords, PINs, or other highly confidential payment credentials through ordinary platform forms.

### 2.5 Technical and Usage Information
We may collect certain information about your use of the platform, such as:

- IP address
- Browser type
- Device information
- Login activity
- Access dates and times
- Platform activity and interaction records

This information helps us maintain platform security, improve performance, and identify suspicious activities.

## 3. How We Use Your Information
We use collected information for the following purposes:

1. To create and manage Buyer and Artisan accounts.
2. To assess artisan registration applications.
3. To verify submitted identity and craft-production information.
4. To manage product listings and marketplace transactions.
5. To process and monitor orders and bookings.
6. To provide order, payment, and booking notifications.
7. To maintain the NFC-based product authentication records.
8. To display relevant artisan and product information to buyers.
9. To manage customer reviews, reports, and complaints.
10. To maintain platform security and prevent unauthorized access.
11. To improve the features and services of the Cultural Marketplace.
12. To comply with applicable legal requirements.

## 4. Sharing of Personal Information
We do not sell your personal information.

However, certain information may be shared when necessary to operate the platform.

### 4.1 With Other Platform Users
- Buyers may view public artisan profiles, product listings, and cultural experience information.
- Artisans may receive necessary buyer information to fulfill orders and manage bookings.
- Administrators may access information required to manage accounts, verify applications, resolve reports, and maintain the platform.

### 4.2 With Service Providers
Information may be shared with authorized service providers when necessary for services such as website hosting, database management, payment processing, email notifications, and delivery arrangements.

Only information necessary for the relevant service should be shared.

### 4.3 When Required by Law
We may disclose personal information when required by applicable laws, regulations, or valid legal orders.

## 5. NFC Product Authentication
The Cultural Marketplace uses NFC technology to help buyers access registered product information.

When an NFC tag is scanned, the platform may display information such as:

- Product name and identification number
- Registered artisan
- Product registration details
- Artisan verification status
- Product information or related platform links

The NFC feature is intended to help buyers check product registration information. It does not independently guarantee the authenticity, cultural origin, or quality of a physical product.

## 6. Protection of Personal Information
We implement reasonable organizational, physical, and technical measures to protect personal information against unauthorized access, alteration, disclosure, loss, or misuse.

These measures may include:

- Password protection and secure authentication
- Role-based access restrictions
- Secure database management
- Data encryption where appropriate
- Administrative monitoring and activity logs
- Regular system maintenance and security checks

However, no online system can guarantee complete security. Users are also responsible for keeping their login credentials confidential.

## 7. Data Retention
We retain personal information only for as long as necessary to fulfill the purposes described in this Privacy Policy, comply with legal obligations, resolve disputes, and maintain legitimate transaction and platform records.

When information is no longer necessary, it will be securely deleted, anonymized, or disposed of in accordance with applicable laws and retention requirements.

Some transaction, security, or legal records may need to be retained even after an account is closed.

## 8. Your Privacy Rights
Under applicable data privacy laws, including the Philippine Data Privacy Act of 2012, you may have the right to:

- Be informed about how your personal information is collected and used.
- Access your personal information.
- Request correction of inaccurate or incomplete information.
- Request deletion or blocking of information when legally permitted.
- Withdraw consent where processing is based on consent.
- Object to certain forms of processing.
- Request data portability when applicable.
- File a complaint with the appropriate authority when your privacy rights have been violated.

These rights are subject to applicable legal conditions and exceptions.

## 9. Cookies and Similar Technologies
The platform may use cookies or similar technologies to maintain user sessions, remember preferences, improve navigation, and monitor website performance.

Users may manage cookies through their browser settings. Disabling certain cookies may affect some platform features.

## 10. Children’s Privacy
The Cultural Marketplace is not intended to collect personal information from children without the required involvement or consent of a parent or legal guardian.

Where applicable, users below the age of majority must follow the platform’s age and consent requirements before creating an account or using services.

## 11. Changes to This Privacy Policy
We may update this Privacy Policy when necessary to reflect changes in platform features, data processing activities, or legal requirements.

When significant changes are made, we will provide an appropriate notice through the platform and, when required, request renewed consent.

The updated version will include its corresponding revision date.

## 12. Contact Information
For questions, concerns, or requests regarding this Privacy Policy or your personal information, please contact:

**Cultural Marketplace Administration**

Email: [Insert Official Platform Email]
Address: [Insert Official Contact Address]

For privacy-related concerns, you may also contact the platform’s designated Data Protection Officer (DPO), once appointed.

---

By using the Cultural Marketplace, you acknowledge that you have been informed about how your personal information may be collected, used, stored, and protected under this Privacy Policy.`;

const DEFAULT_TERMS_AND_CONDITIONS = `# TERMS & CONDITIONS
Cultural Marketplace: An Online Platform for Agusan del Sur’s Indigenous Crafts and Experiences

Effective Date: The date this version is published on the platform.

## 1. Acceptance and Platform Role
By creating an account or using the Cultural Marketplace, you agree to these Terms & Conditions and the Privacy Policy. The platform provides services for discovering and listing crafts, placing orders, and booking cultural experiences.

The platform facilitates interactions between customers and artisans. Artisan approval on the platform is not government recognition or certification, and product registration or an NFC record does not by itself guarantee authenticity, cultural origin, or quality.

## 2. Accounts and Account Security
Provide accurate information when creating and maintaining your account, and keep your sign-in credentials confidential. You are responsible for activity carried out through your account. Contact the Cultural Marketplace Administration if you believe your account has been accessed without permission.

Use the platform lawfully and do not interfere with its security, availability, or other users’ access.

## 3. Product Listings
Artisans are responsible for providing accurate product descriptions, prices, availability, materials, and cultural information, and for ensuring they are entitled to list and share the related content. Customers should review listing details and applicable delivery information before placing an order.

The platform may review, limit, or remove listings that appear inaccurate, unlawful, or inconsistent with platform policies.

## 4. Orders, Payments, and Delivery
Orders are subject to availability and the details shown during checkout. Use only the payment methods offered by the platform and follow the instructions provided for each order. Never share payment passwords or PINs through ordinary platform forms or messages.

Delivery arrangements and tracking may involve third-party courier services. Any cancellation, return, refund, or payment issue is handled under the applicable platform instructions, the terms shown for the transaction, and applicable law.

## 5. Cultural Experiences and Bookings
Bookings depend on the session schedule, location, and available capacity shown on the platform. Customers are responsible for providing accurate participant information and following the instructions for their booking. Artisans are responsible for keeping their experience descriptions and schedules accurate and communicating relevant changes through the platform.

Booking changes, cancellations, and attendance issues are handled according to the instructions provided for the booking and applicable law.

## 6. Reviews and Communications
Reviews and messages should be honest, relevant, and respectful. Do not submit unlawful, misleading, threatening, harassing, or privacy-invasive content. The platform may review or remove content and may take action on accounts when needed to address violations or protect users.

## 7. Content and Cultural Information
Only submit photographs, descriptions, and other materials that you are authorized to share. Respect the rights, permissions, and cultural protocols that apply to Indigenous knowledge, designs, and community information. The platform may display submitted listing and profile content as needed to operate the marketplace and present it to users.

## 8. NFC and Product Information
NFC pages provide access to product registration information available on the platform. They are an informational feature and are not an independent guarantee of a physical product’s authenticity, cultural origin, or quality.

## 9. Platform Availability and Changes
The platform may update features or these Terms & Conditions. Updated terms will be published through the platform, with notice provided when appropriate. Continued use after an update takes effect means you accept the updated terms, subject to applicable law.

The platform may be temporarily unavailable for maintenance or due to circumstances outside its control. Nothing in these Terms removes rights that cannot be excluded under applicable law.

## 10. Account Restrictions and Contact
The platform may restrict or suspend access when reasonably needed to investigate suspected misuse, protect users, or enforce these Terms and platform policies.

For questions about these Terms, contact the Cultural Marketplace Administration through the platform’s available support channels.`;

function LegalDocumentText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/);

  return (
    <div className="space-y-3 text-sm leading-6 text-stone-700">
      {blocks.map((block, index) => {
        const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
        const heading = lines[0]?.match(/^#{1,3}\s+(.+)$/);
        const clean = (line: string) => line.replace(/\*\*/g, '').trim();

        if (heading) {
          return (
            <h3 key={index} className="pt-2 font-sans text-base font-bold text-brand-900">
              {clean(heading[1])}
            </h3>
          );
        }

        if (lines.every((line) => line.startsWith('- '))) {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {lines.map((line, lineIndex) => <li key={lineIndex}>{clean(line.slice(2))}</li>)}
            </ul>
          );
        }

        if (lines.every((line) => /^\d+\.\s/.test(line))) {
          return (
            <ol key={index} className="list-decimal space-y-1 pl-5">
              {lines.map((line, lineIndex) => <li key={lineIndex}>{clean(line.replace(/^\d+\.\s/, ''))}</li>)}
            </ol>
          );
        }

        if (lines.length === 1 && /^-{3,}$/.test(lines[0])) {
          return <hr key={index} className="border-abaca-200" />;
        }

        return <p key={index} className="whitespace-pre-line">{block.replace(/\*\*/g, '')}</p>;
      })}
    </div>
  );
}

export default function RegistrationLegalConsent({
  checked,
  onChange,
  termsAndConditions,
  privacyPolicy,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  termsAndConditions: string;
  privacyPolicy: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeDocument, setActiveDocument] = useState<'privacy' | 'terms' | null>(null);

  function openDocument(document: 'privacy' | 'terms') {
    setActiveDocument(document);
    dialogRef.current?.showModal();
  }

  const activeText = activeDocument === 'privacy'
    ? privacyPolicy.trim() || DEFAULT_PRIVACY_POLICY
    : activeDocument === 'terms'
      ? termsAndConditions.trim() || DEFAULT_TERMS_AND_CONDITIONS
      : '';

  return (
    <>
      <div
        className="flex min-w-0 items-start gap-2 text-xs leading-5 text-stone-600"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        <input
          id="registration-legal-consent"
          type="checkbox"
          className="mt-1 h-4 w-4 shrink-0 accent-[#8B0000]"
          checked={checked}
          onChange={(event) => onChange(event.currentTarget.checked)}
          required
        />
        <div className="min-w-0">
          <label htmlFor="registration-legal-consent">I have read and agree to the </label>
          <button
            type="button"
            className="font-semibold text-crimson-700 underline underline-offset-2 hover:text-crimson-800"
            onClick={() => openDocument('privacy')}
          >
            Privacy Policy
          </button>
          {' and '}
          <button
            type="button"
            className="font-semibold text-crimson-700 underline underline-offset-2 hover:text-crimson-800"
            onClick={() => openDocument('terms')}
          >
            Terms &amp; Conditions
          </button>
          .
        </div>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="registration-legal-title"
        onClose={() => setActiveDocument(null)}
        className="max-h-[85vh] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl border-0 bg-white p-0 text-left shadow-2xl backdrop:bg-charcoal-900/60"
        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
      >
        <div className="flex max-h-[85vh] flex-col">
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-abaca-200 bg-canvas/40 px-5 py-4 sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/images/cultural-marketplace-logo.png"
                alt="Cultural Marketplace"
                className="h-11 w-auto max-w-[48px] shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-tight">
                  <span className="text-[#8B0000]">Cultural</span>{' '}
                  <span className="text-[#FFA500]">Marketplace</span>
                </p>
                <p className="mt-0.5 text-[9px] font-bold leading-tight text-[#B00000]">
                  Agusan del Sur Indigenous Crafts and Experiences
                </p>
                <h2 id="registration-legal-title" className="mt-2 font-sans text-base font-bold text-brand-900">
                  {activeDocument === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-canvas hover:text-stone-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              aria-label="Close legal document"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-7">
            {activeText && <LegalDocumentText text={activeText} />}
          </div>
        </div>
      </dialog>
    </>
  );
}
