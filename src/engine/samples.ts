export interface Sample {
  id: string;
  title: string;
  tag: string;
  text: string;
}

// Written by the team as realistic test requests. Business names are invented.
export const SAMPLES: Sample[] = [
  {
    id: "coaching",
    title: "Coaching institute website",
    tag: "Hinglish",
    text:
      "Hi bhai, hamare coaching institute ke liye ek website banani hai. Ekdum modern look chahiye, bade institutes jaisa. Courses, faculty aur results ke pages hone chahiye, aur ek admission enquiry form bhi. Content hum WhatsApp pe bhej denge. 15 tareekh se pehle live ho jaye toh best hai. Budget thoda tight hai.",
  },
  {
    id: "brief",
    title: "The problem statement's example",
    tag: "English",
    text: "Build a modern website quickly.",
  },
  {
    id: "d2c",
    title: "D2C skincare store",
    tag: "English",
    text:
      "Hey! We're launching our organic skincare brand GlowRoot and need an online store, something premium and clean. We'll have around 25 products at launch. Customers should be able to pay with UPI and cards, and we need order tracking. We will send all product photos and descriptions. Budget is Rs 60,000 to 80,000. We want to go live before Diwali, ideally in 3 weeks, etc.",
  },
  {
    id: "clinic",
    title: "Clinic appointment app",
    tag: "Hinglish",
    text:
      "Doctor sahab ko apne clinic ke liye ek app chahiye jisme patients appointment book kar sakein aur reports download kar sakein. Android pe chahiye, iOS baad mein dekhenge. Simple sa design rakhna, budget kam hai. 2 mahine mein ho jaye toh accha hai.",
  },
  {
    id: "logo",
    title: "Cafe logo and cards",
    tag: "English",
    text:
      "Need a logo for my cafe Kulhad Corner in Patna. Something cool and minimal. I need PNG and SVG files plus visiting cards. Want it by 20 January. Budget Rs 5000, 2 rounds of revisions.",
  },
];

export const SAMPLE_REPLIES: Record<string, string> = {
  coaching:
    "Launch 15 January ko fixed hai. Home, About aur Contact pages bhi chahiye. Enquiries email pe aani chahiye. Look ke liye sunriseacademy.in jaisa clean design pasand hai. Budget Rs 25,000 hai. Domain hamare paas already hai.",
  brief:
    "We need Home, Services and Contact pages with a contact form. Launch date is 30 January, fixed. Budget is Rs 20,000. We like the look of stripe.com. We will provide the text and logo.",
  d2c:
    "Final date is 25 October, fixed. We'll use Shopify. Enquiries and order emails should go to our email. We like the look of minimalist-store.com.",
  clinic:
    "Budget Rs 1.5 lakh hai. Launch 1 March ko fixed hai. Screens: login, booking, reports aur profile. Content aur doctor ki photos hum denge.",
  logo: "Brand name is final: Kulhad Corner. We like the look of bluetokai.com. Delivery by 20 January is fixed.",
};
