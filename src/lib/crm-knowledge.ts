/**
 * Verified K. Chinnadurai & Co. Company Knowledge Base (Source of Truth).
 * AI replies MUST be grounded ONLY in this data + verified Shopify order records.
 * Never invent prices, inventory counts, discounts, or unverified policies.
 */

export const KC_COMPANY_KB = {
  brand: "K. Chinnadurai & Co.",
  founded: 1970,
  website: "https://www.kchinnaduraiandco.com",
  whatsapp: "+91 94882 02320",
  tracking_portal:
    "https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx",
  branches: [
    {
      name: "Eral Branch (1970)",
      city: "Eral",
      pincode: "628801",
      address: "5/1, Sivan Kovil Keezha Theru, Opposite Eral Bus Stand, Eral, Tamil Nadu – 628801",
      phone: "04630-271254",
    },
    {
      name: "Thiruchendur Branch (2016)",
      city: "Thiruchendur",
      pincode: "628215",
      address: "130, North Car Street (N Car St), Thiruchendur, Tamil Nadu – 628215",
      phone: "04639-242777",
    },
    {
      name: "Thoothukudi Branch (2020)",
      city: "Thoothukudi",
      pincode: "628001",
      address: "Toovipuram Main Road, Thoothukudi, Tamil Nadu – 628001",
      phone: "0461-2111111",
    },
    {
      name: "Chennai Branch (2024)",
      city: "Chennai",
      pincode: "600073",
      address: "Velachery Main Road, Ramnagar, Palaniappa Nagar, Chennai – 600073",
      phone: "044-21111111",
    },
    {
      name: "Tirunelveli Branch (2025)",
      city: "Tirunelveli",
      pincode: "627003",
      address: "9, Thiruvananthapuram Road, Vannarpettai, Tirunelveli, Tamil Nadu – 627003",
      phone: "0462-2111111",
    },
    {
      name: "Dindigul Branch (2026)",
      city: "Dindigul",
      pincode: "624002",
      address: "Palani Rd, opposite KT Super Speciality Hospital, Bypass Junction, Dindigul, Tamil Nadu – 624002",
      phone: "0451-2222222",
    },
  ],
  policies: {
    shipping: "Free shipping across India on orders above ₹1,000. Worldwide shipping available.",
    cod: "Cash on Delivery (COD) / Partial COD available below ₹5,000 for non-customizable orders (typically ₹199 advance via UPI + remaining balance on delivery).",
    returns: "Easy returns up to 7 days from delivery.",
    customization: "Pre-pleating (Zip & Go), blouse stitching, fall & pico, and gift wrapping are available on eligible sarees. Customized orders require confirmation and are generally not eligible for COD.",
    video_call: "Live Video Call Shopping is available on WhatsApp (+91 94882 02320).",
  },
  quick_replies: [
    {
      id: "greeting_en",
      label: "Greeting (EN)",
      text: "Vanakkam! Thank you for contacting K. Chinnadurai & Co. How can we assist you today?",
    },
    {
      id: "greeting_ta",
      label: "Greeting (தமிழ்)",
      text: "வணக்கம்! K. Chinnadurai & Co.-க்கு தொடர்பு கொண்டதற்கு நன்றி. உங்களுக்கு எவ்வாறு உதவலாம்?",
    },
    {
      id: "cod_policy",
      label: "Partial COD Policy",
      text: "COD is available below ₹5,000 for non-customizable orders with ₹199 advance via UPI and the balance payable on delivery.",
    },
    {
      id: "shipping_policy",
      label: "Shipping Info",
      text: "We offer Free Shipping across India on all orders above ₹1,000 and ship via India Post Speed Post. Worldwide shipping is also available.",
    },
    {
      id: "video_call",
      label: "Video Call Shopping",
      text: "You can book a live Video Call Shopping session with our showroom team on WhatsApp: +91 94882 02320.",
    },
    {
      id: "tracking_link",
      label: "India Post Tracking",
      text: "You can track your India Post parcel anytime here: https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx",
    },
  ],
};

export function buildKnowledgePromptContext(): string {
  const branchText = KC_COMPANY_KB.branches
    .map((b) => `- ${b.name}: ${b.address} (Phone: ${b.phone})`)
    .join("\n");
  return `
COMPANY: ${KC_COMPANY_KB.brand} (Founded ${KC_COMPANY_KB.founded})
WEBSITE: ${KC_COMPANY_KB.website}
WHATSAPP: ${KC_COMPANY_KB.whatsapp}

POLICIES (AUTHORITATIVE — DO NOT INVENT OR MODIFY):
- Shipping: ${KC_COMPANY_KB.policies.shipping}
- COD / Partial COD: ${KC_COMPANY_KB.policies.cod}
- Returns: ${KC_COMPANY_KB.policies.returns}
- Customization: ${KC_COMPANY_KB.policies.customization}
- Video Call Shopping: ${KC_COMPANY_KB.policies.video_call}
- Tracking Portal: ${KC_COMPANY_KB.tracking_portal}

BRANCHES:
${branchText}

STRICT RULES:
1. Reply warmly in the SAME language the customer used (Tamil or English).
2. NEVER invent prices, stock availability, discounts, or tracking numbers.
3. For refunds, complaints, damaged goods, or uncertain requests, state clearly that a team member will review and respond.
`.trim();
}
