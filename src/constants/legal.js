/**
 * SokoMw legal content — Terms & Conditions and Privacy Policy.
 * Shown on the login page; users must agree before creating an account.
 * Drafted against the app's real features (marketplace, shops, services,
 * looking-for, statuses, chats/calls, vouching, featured listings) and the
 * Malawi Data Protection Act, 2024 (MACRA is the data protection authority).
 */

export const LEGAL = {
  appName: 'SokoMw',
  legalName: 'SokoMw Marketplace',
  contactEmail: 'support@sokomw.com',
  jurisdiction: 'the Republic of Malawi',
  effectiveDate: '1 January 2027',
  featuredPriceMwk: 'MWK 2,500',
  featuredDurationDays: 7,
  minimumAge: 18,
}

export const TERMS_SECTIONS = [
  {
    id: 'acceptance',
    title: '1. Acceptance of These Terms',
    body:
      'Welcome to SokoMw, a digital marketplace that connects buyers, sellers, service providers, users across Malawi. By creating an account, logging in, browsing or using any part of the SokoMw platform (the "Platform"), you agree to be bound by these Terms & Conditions (the "Terms"). If you do not agree with any part of these Terms, you must not create an account or use the Platform. When you tick the "I agree" box during sign-up, that tick forms a legally binding agreement between you and SokoMw.',
  },
  {
    id: 'eligibility',
    title: '2. Eligibility',
    body:
      `You must be at least ${LEGAL.minimumAge} years old to create an account or use the Platform. By creating an account you confirm that you are of legal age in ${LEGAL.jurisdiction} and have full legal capacity to enter into this agreement. You may only hold one account and you must provide accurate, complete and current information (including a valid email address). SokoMw may verify your identity and age at any time and may suspend or close accounts that fail such checks.`,
  },
  {
    id: 'account',
    title: '3. Account Registration & Security',
    body:
      'You are responsible for everything done through your account. Keep your password secret, choose a strong password, and notify SokoMw immediately if you suspect unauthorised access. You may not share your login credentials, sell or transfer your account, or create accounts through automated means. One-time passwords (OTP) sent to your email are confidential — never share them with anyone, including people claiming to be SokoMw staff. We will never ask for your OTP or password.',
  },
  {
    id: 'platform-use',
    title: '4. Using the Platform',
    body:
      'SokoMw provides a venue for users to list products, open shops, offer and request services, publish "Looking For" requests, chat, call and confirm deals. You may use the Platform only for lawful, personal and commercial purposes consistent with these Terms. You agree not to misuse the Platform, attempt to access systems you are not authorised for, interfere with other users, or use bots, scrapers or automated tools without our written permission.',
  },
  {
    id: 'user-content',
    title: '5. Your Content & Listings',
    body:
      'You are solely responsible for everything you post — listings, shop details, service offers, "Looking For" requests, photos, videos, reviews, vouches and messages. You confirm that: (a) you own or have permission to use everything you upload; (b) your content is true, accurate and not misleading; (c) items you sell are genuine and lawfully yours; and (d) prices are stated honestly in Malawian Kwacha (MWK). By posting content you grant SokoMw a non-exclusive, royalty-free licence to store, display and process it to operate the Platform. You must remove or correct content that becomes inaccurate.',
  },
  {
    id: 'prohibited',
    title: '6. Prohibited Content & Conduct',
    body:
      'You must not post or do anything that is illegal, fraudulent, counterfeit, stolen, obscene, defamatory, hateful, threatening, harassing, or that infringes someone else\'s rights. Without limitation, you may not list weapons, ammunition, drugs, or other items prohibited by the laws of Malawi; misrepresent the condition or origin of goods; artificially inflate trust scores or vouch scores; create fake accounts, fake listings or fake deals; share other people\'s personal data without consent; or attempt to transact outside the Platform to avoid platform rules. SokoMw may remove any content and suspend any account that violates these rules, without notice.',
  },
  {
    id: 'transactions',
    title: '7. Transactions Between Users',
    body:
      'SokoMw is a platform that facilitates introductions and communication. It is not a party to any sale, hire, or service contract between users, and does not hold goods or guarantee payments. All agreements, pricing, delivery, payment and performance are between the users directly, at their own risk. Always deal honestly and fairly: only confirm a "deal" when a real transaction has taken place — fake deal confirmations are detected and lead to suspension. When meeting in person, choose a public place, bring someone you trust, inspect goods before paying, and never share your OTP or banking secrets.',
  },
  {
    id: 'fees',
    title: '8. Fees & Paid Features',
    body:
      `Creating an account, browsing and posting most content is free. Certain optional features cost money. A "Featured Listing" currently costs ${LEGAL.featuredPriceMwk} and runs for ${LEGAL.featuredDurationDays} days — pricing may change with notice. Fees are paid by the methods offered on the Platform and are non-refundable except where required by law. SokoMw may introduce, change or withdraw fees at any time; you will be told the applicable fee before you pay.`,
  },
  {
    id: 'trust',
    title: '9. Verification, Vouching & Trust',
    body:
      'SokoMw provides optional verification badges, vouch scores and trust tiers to help users judge each other. These are community signals only — they are not guarantees of identity, quality or behaviour. Verification status may be withdrawn if you do not meet the requirements. Vouching for someone who later commits fraud, or arranging mutual/fake vouches, may result in suspension.',
  },
  {
    id: 'calls-chats',
    title: '10. Chats & Calls',
    body:
      'SokoMw offers messaging and audio/video calling between users. You agree to use these for genuine platform conversations only. Do not use calls or chats to harass, defraud, spam or share harmful content. Recordings, if any, are subject to our Privacy Policy and applicable law.',
  },
  {
    id: 'ip',
    title: '11. Intellectual Property',
    body:
      'The SokoMw name, logo, design, and platform software are the property of SokoMw and its licensors. You may not copy, reproduce or use them without permission. Your content remains yours, subject to the licence granted in these Terms.',
  },
  {
    id: 'privacy',
    title: '12. Privacy & Data Protection',
    body:
      `We process your personal data in line with our Privacy Policy (available on the sign-up page) and the Malawi Data Protection Act, 2024. By using the Platform you consent to the collection and processing described there, including the transfer of data to our service providers. You may exercise your rights to access, correct, delete, restrict and port your data by contacting us at ${LEGAL.contactEmail}.`,
  },
  {
    id: 'disclaimer',
    title: '13. No Warranties',
    body:
      'The Platform is provided "as is" and "as available" without warranties of any kind, whether express or implied, including accuracy, reliability, availability or fitness for a particular purpose. SokoMw does not verify every user, item or listing and does not warrant that any transaction will be safe, legal or successful. You rely on the Platform and other users at your own risk.',
  },
  {
    id: 'liability',
    title: '14. Limitation of Liability',
    body:
      `To the maximum extent permitted by the laws of ${LEGAL.jurisdiction}, SokoMw shall not be liable for indirect, incidental, special or consequential damages, loss of profits, data or goodwill, or for any loss arising from disputes between users. SokoMw\'s total liability arising out of or related to the Platform shall not exceed the total fees you have paid to SokoMw in the three months before the event giving rise to liability. Nothing in these Terms excludes liability that cannot lawfully be excluded.`,
  },
  {
    id: 'indemnity',
    title: '15. Indemnification',
    body:
      'You agree to indemnify and hold harmless SokoMw, its owners, staff and service providers from any claims, losses, damages or expenses (including legal fees) arising out of your use of the Platform, your content, or your breach of these Terms.',
  },
  {
    id: 'termination',
    title: '16. Suspension & Termination',
    body:
      'SokoMw may suspend or close your account, remove your content, or restrict your access if you breach these Terms, behave fraudulently or abusively, or if required by law. You may close your account at any time by contacting us. Where your account is closed, content you posted may be removed and any outstanding obligations to other users remain your responsibility.',
  },
  {
    id: 'disputes',
    title: '17. Disputes & Governing Law',
    body:
      `These Terms are governed by the laws of ${LEGAL.jurisdiction}. You and SokoMw agree to first try to resolve any dispute informally by contacting support at ${LEGAL.contactEmail}. Disputes not resolved informally shall be subject to the exclusive jurisdiction of the courts of ${LEGAL.jurisdiction}.`,
  },
  {
    id: 'changes',
    title: '18. Changes to These Terms',
    body:
      'We may update these Terms from time to time. The latest version will always be shown on the sign-up page, and significant changes will be highlighted. Continuing to use the Platform after changes take effect means you accept the updated Terms. Continued use of the Platform is your acceptance of any revised Terms.',
  },
  {
    id: 'general',
    title: '19. General Provisions',
    body:
      'If any part of these Terms is found to be unenforceable, the rest remains in force. Our failure to enforce a provision is not a waiver. These Terms are the entire agreement between you and SokoMw regarding the Platform. You may not assign your account or rights without our consent.',
  },
  {
    id: 'contact',
    title: '20. Contact Us',
    body:
      `Questions about these Terms or the Platform can be sent to ${LEGAL.contactEmail}.`,
  },
]

export const PRIVACY_SECTIONS = [
  { id: "p-intro", title: "1. Who we are", body: "SokoMw (sokomw.com) is an online marketplace for Malawi where people buy, sell, offer services, open shops, post requests, chat and call. This policy explains what data we collect, how we use and share it, and your choices. It is intended to comply with the Malawi Data Protection Act, 2024." },
  { id: "p-google", title: "2. Google Sign-In data", body: "If you choose to sign in with Google, we receive your Google account email address, name, profile picture and Google account identifier. We use them only to create your account, sign you in, show your profile and keep your account secure. We do not access your Gmail, Drive, contacts or calendar, and we do not receive your Google password. We do not sell Google user data, use it for advertising, or use it to train AI models. We share it only with the providers that run sign-in and our database, or when the law requires it. SokoMw's use of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements. You can remove SokoMw's access at myaccount.google.com/permissions and ask us to delete the data." },
  { id: "p-data", title: "3. Information you give us", body: "Account and profile: email, username, name, password (stored as a hash), photo, phone or WhatsApp number, city, district and area.\nContent: listings, shops, services, requests, photos, videos, comments, reviews, vouches and reports.\nActivity between users: messages, call setup records, offers, orders and deal confirmations.\nVerification (only if you apply): documents such as a national ID, passport, driver's licence, selfie, business registration, tax document or proof of address.\nPayments: transaction references, amount, status and related details for paid features." },
  { id: "p-auto", title: "4. Information collected automatically", body: "Device and browser details, sessions, sign-in and security events, push notification subscriptions, public encryption keys, and activity such as searches, listing views, saves and follows." },
  { id: "p-perms", title: "5. Device permissions", body: "Location: used, with your permission, to fill in your area and show places near you.\nCamera and microphone: used when you make calls or record and upload media.\nNotifications: used to alert you about calls, messages and activity.\nYou can turn these off in your browser or device settings." },
  { id: "p-use", title: "6. How we use your data", body: "To run your account; publish and match listings, services and requests; deliver messages, calls, notifications and emails; process payments; verify users; calculate trust scores; prevent fraud and abuse; provide support; and improve the platform. We process data with your consent, to provide the service you asked for, to meet legal duties, and to keep users safe." },
  { id: "p-chat", title: "7. Messages and calls", body: "Newer chat messages are end-to-end encrypted where both people's devices support it. Older messages, and messages where encryption is not available, are not end-to-end encrypted. We process call connection data to set up calls. Chats with SokoMw Support are not end-to-end encrypted and are read by our support administrators." },
  { id: "p-share", title: "8. Who we share data with", body: "Other users see what you publish, such as your profile and listings.\nProviders that help run SokoMw: Supabase (database and sign-in), Vercel (hosting), Cloudflare (storage, security checks and call connection), Google (sign-in), Brevo (email), Africa's Talking (SMS codes), PayChangu (payments), BigDataCloud and OpenStreetMap (turning location coordinates into place names), and AI providers such as Groq and Hugging Face (text or images you submit to AI features).\nAuthorities, where the law requires it or to protect people from harm.\nWe do not sell your personal data." },
  { id: "p-transfer", title: "9. International transfers", body: "Some providers process data outside Malawi. Where they do, we take steps to protect it as the Data Protection Act, 2024 requires." },
  { id: "p-security", title: "10. Security", body: "We use encrypted connections (HTTPS), password hashing and access controls, and limit staff access. No system is completely secure." },
  { id: "p-retention", title: "11. Retention and deletion", body: "We keep data while your account is open and as long as needed to provide the service. To delete your account and data, including Google data, email support@sokomw.com from your account email. We then delete or anonymise it, except records we must keep by law or to prevent fraud." },
  { id: "p-rights", title: "12. Your rights", body: "You may ask to access, correct, delete, restrict or object to the use of your data, receive a copy, or withdraw consent. Email support@sokomw.com. You may also complain to the Malawi Communications Regulatory Authority (MACRA)." },
  { id: "p-breaches", title: "13. Data breaches", body: "If a breach is likely to put your rights at risk, we will notify the authority and affected users as the law requires." },
  { id: "p-children", title: "14. Children", body: "SokoMw is only for people aged 18 and older." },
  { id: "p-changes", title: "15. Changes", body: "We will post updates on this page with a new effective date and tell you about significant changes." },
  { id: "p-contact", title: "16. Contact us", body: "Privacy questions and requests: support@sokomw.com." },
]
