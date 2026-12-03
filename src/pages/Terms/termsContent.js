// Terms & Conditions text for /terms.
// DRAFT written from how the platform works today (2026-12-02) — to be reviewed by Milo's legal counsel before launch
// (TEST_PLAN F-7). Company name and contact come from the site footer. Edit the text here; Terms.jsx only renders it.

export const TERMS_LAST_UPDATED = "2 December 2026";
export const TERMS_CONTACT_EMAIL = "help@milo.social";

/** Sections: { id, title, paragraphs?: string[], items?: string[], note?: string } — rendered in that order. */
export const TERMS_SECTIONS = [
  {
    id: "about",
    title: "1. About these terms",
    paragraphs: [
      "These Terms & Conditions (“Terms”) govern your use of Milo — the website at https://milo.social, the Milo mobile apps and related services (together, the “Platform”), operated by Milo Pvt. Limited (“Milo”, “we”, “us”).",
      "By creating an account or using the Platform you agree to these Terms and to our Privacy Policy. If you do not agree, please do not use the Platform.",
    ],
  },
  {
    id: "eligibility",
    title: "2. Who can use Milo",
    items: [
      "You must be at least 18 years old, or use the Platform under the supervision of a parent or legal guardian who accepts these Terms on your behalf.",
      "You must give accurate information and keep it up to date.",
      "You are responsible for everything done through your account. Keep your login details private and tell us at once if you think your account has been misused.",
    ],
  },
  {
    id: "role",
    title: "3. What Milo does — and doesn't do",
    paragraphs: [
      "Milo is a platform that connects pet parents with each other and with independent veterinarians, day cares, groomers, walkers, trainers, shops, NGOs, rescue activists and pet-friendly places (“Providers”).",
      "Providers are independent. They are not Milo's employees or agents, and Milo is not a party to any agreement between you and a Provider. Each Provider is solely responsible for the services and products it offers, their quality, safety, pricing and legality.",
      "Nothing on the Platform is veterinary or medical advice. Always consult a qualified veterinarian about your pet's health. In an emergency, contact your nearest veterinary hospital directly — do not rely on the Platform.",
    ],
  },
  {
    id: "listings",
    title: "4. Listings and verification",
    items: [
      "Providers must list only businesses or profiles they own or are authorised to represent, with truthful details, photos, timings and prices.",
      "Some listings are marked “Verified”. This means Milo has checked certain details the Provider supplied; it is not an endorsement or guarantee of the Provider's services.",
      "Places submitted by users are reviewed before they are published. We may edit, decline, unpublish or remove any listing at our discretion, for example if it is inaccurate, duplicated or breaks these Terms.",
      "Business details imported from Google Maps are shown with Google's attribution and remain subject to Google's terms.",
    ],
  },
  {
    id: "bookings",
    title: "5. Bookings",
    items: [
      "A booking request made through the Platform is a request to the Provider. The Provider confirms, rejects or completes it; the service itself is delivered by the Provider.",
      "Prices shown are set by the Provider. Unless the Platform clearly says otherwise, you pay the Provider directly and any refund is between you and the Provider.",
      "You can cancel your own booking from “My Bookings” while it is still pending or confirmed and the service day has not ended. Other changes (date, time, service) must be arranged with the Provider.",
      "Providers must honour bookings they confirm, keep booking statuses up to date and treat animals in their care with proper skill and care.",
      "A booking marked “Verified by Milo” has been reviewed by our team; this does not make Milo responsible for the service.",
    ],
  },
  {
    id: "lost-found-adoption",
    title: "6. Lost & Found, adoption and matching",
    items: [
      "Lost & Found reports, sightings and claims are available to signed-in members only. Post only genuine reports about animals you have lost or found, and keep them up to date (mark them resolved or reunited).",
      "Before handing over a found animal, the finder should take reasonable steps to confirm the claimant is the real owner (for example photos, vet records or microchip details). Milo does not verify ownership and is not responsible for the outcome of a claim.",
      "Adoption on Milo is for rehoming animals responsibly. Selling animals, charging for an adoption beyond genuine documented costs, or rehoming to anyone who cannot care for the animal is not allowed.",
      "Pet matching (for companionship or breeding) is arranged between owners. Owners are responsible for the health, consent and welfare of their animals and for following all applicable laws and breeding rules.",
      "When you meet other members — to return a pet, adopt or arrange a match — meet in a safe public place and use your own judgement. Milo is not responsible for meetings arranged between members.",
    ],
  },
  {
    id: "shops",
    title: "7. Marketplace and shops",
    paragraphs: [
      "Shops list their own products, prices and stock. Orders, payment, delivery, returns and product quality are between you and the shop. Shops must comply with consumer-protection and product-safety laws, including for food and medicines for animals.",
    ],
  },
  {
    id: "content",
    title: "8. Your content",
    items: [
      "You keep ownership of the photos, videos, posts, reviews, comments, reports and other content you share (“Your Content”).",
      "You give Milo a non-exclusive, worldwide, royalty-free licence to host, store, display, adapt (for example resize or transcode) and share Your Content on the Platform and in promoting the Platform. This licence ends when you delete the content or your account, except for copies others have already shared or that we must keep by law.",
      "You confirm you have the rights to Your Content and that it does not infringe anyone else's rights or privacy.",
      "Community posts and reels are reviewed before they appear in the feed. We may decline, hide or remove content and tell you the reason.",
      "Reviews must reflect your genuine experience. Fake, paid or retaliatory reviews are not allowed.",
    ],
  },
  {
    id: "conduct",
    title: "9. Things you must not do",
    items: [
      "Harm, neglect or exploit animals, or post content showing or encouraging animal cruelty. You must follow the Prevention of Cruelty to Animals Act, 1960 and related rules.",
      "Sell or trade animals, wildlife or animal parts, or any item whose sale is illegal.",
      "Harass, threaten, impersonate or mislead other members, or collect their personal data without consent.",
      "Post content that is unlawful, obscene, hateful, defamatory, spam or that infringes intellectual property.",
      "Interfere with the Platform's security, scrape it, reverse-engineer it or use it to send malware.",
      "Create fake listings, fake reports or multiple accounts to get around a restriction.",
    ],
    note: "You can report a member, post or listing from the Platform. Our team reviews every report.",
  },
  {
    id: "notifications",
    title: "10. Notifications and communication",
    paragraphs: [
      "We send in-app and push notifications about your bookings, requests, reports, matches and account, and may send important service messages by email. You can turn push notifications off in your browser or device settings; some service messages cannot be switched off while you have an account.",
    ],
  },
  {
    id: "privacy",
    title: "11. Privacy",
    paragraphs: [
      "Our Privacy Policy explains what personal data we collect and how we use it. Some information you choose to share — such as contact details on a Lost & Found report or a listing — is visible to other members.",
    ],
  },
  {
    id: "ip",
    title: "12. Milo's intellectual property",
    paragraphs: [
      "The Platform, its design, software, logos and the name “Milo” belong to Milo Pvt. Limited or its licensors. You may use the Platform only as these Terms allow; no other rights are granted.",
    ],
  },
  {
    id: "third-party",
    title: "13. Third-party services",
    paragraphs: [
      "The Platform uses third-party services such as Google Maps, Google and Facebook sign-in, Firebase and Amazon Web Services, and links to third-party websites. Their own terms and privacy policies apply, and Milo is not responsible for them.",
    ],
  },
  {
    id: "disclaimer",
    title: "14. Disclaimers and limitation of liability",
    items: [
      "The Platform is provided “as is” and “as available”. We work to keep it accurate and running, but we do not guarantee that it will be uninterrupted, error-free, or that any listing, review or report is accurate.",
      "To the fullest extent permitted by law, Milo is not liable for any indirect or consequential loss, or for loss, injury, illness or death of any person or animal arising from services, products, adoptions, matches, claims or meetings arranged between users and Providers.",
      "Where Milo is found liable, our total liability to you is limited to the amount (if any) you paid Milo for the Platform in the six months before the claim, or ₹1,000, whichever is higher.",
      "Nothing in these Terms limits liability that cannot be limited under Indian law.",
    ],
  },
  {
    id: "indemnity",
    title: "15. Indemnity",
    paragraphs: [
      "You agree to compensate Milo for claims, losses and reasonable costs arising from your breach of these Terms, Your Content, or services or products you provide through the Platform.",
    ],
  },
  {
    id: "termination",
    title: "16. Suspension and closing your account",
    paragraphs: [
      "You can delete your account at any time from your profile. We may suspend or close an account, or remove content and listings, if we reasonably believe these Terms or the law have been broken, or to protect members or animals. Sections that by their nature should continue (such as Your Content licence for already-shared content, disclaimers, liability and governing law) survive termination.",
    ],
  },
  {
    id: "changes",
    title: "17. Changes to these terms",
    paragraphs: [
      "We may update these Terms as the Platform changes. We will post the new version here with a new “last updated” date, and tell you in the app for important changes. Using the Platform after an update means you accept the updated Terms.",
    ],
  },
  {
    id: "law",
    title: "18. Governing law and disputes",
    paragraphs: [
      "These Terms are governed by the laws of India. We encourage you to contact us first so we can try to resolve any concern. Subject to that, the courts of India have jurisdiction over any dispute arising from these Terms or the Platform.",
    ],
  },
  {
    id: "grievance",
    title: "19. Contact and grievances",
    paragraphs: [
      `For questions, complaints about content or members, or any grievance under the Information Technology Act, 2000 and the rules made under it, write to our Grievance Officer at ${TERMS_CONTACT_EMAIL}. We acknowledge complaints within 24 hours and aim to resolve them within 15 days.`,
    ],
  },
];
