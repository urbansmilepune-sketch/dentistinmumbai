// Answer-first content for the city treatment pages (/treatment/[slug]).
//
// Root canal and dental implants have their own bespoke pages; every other
// treatment renders from the shared template using the guide below (approved
// braces mockup, Ashish, 14 Dec 2026).
//
// Price ranges are TYPICAL MARKET RANGES, clearly labelled as such on the page.
// They come from public price lists of dental chains and clinics (Clove
// Dental, toothsi, ClinicSpots; Dec 2026) cross-checked against the fees
// dentists publish on dentistIN. They are never presented as a dentist's
// quote. Real published fees are shown separately, with their count.
//
// `floor` is the lowest believable full fee for the treatment. A published
// fee below it (e.g. ₹400 for braces) is almost always a consultation charge
// typed into the wrong box, so the page leaves it out and says so.
//
// No dentist or team member is named as author or reviewer anywhere here.

export type CostRow = [label: string, range: string]
export type Faq = { q: string; a: string }

export type TreatmentGuide = {
  /** Short name used in sentences, e.g. "braces". */
  short: string
  /** Heading word, e.g. "Braces & Aligners Cost". */
  costTitle: string
  /** Range for the <title>, e.g. "₹25,000–₹2,50,000". */
  titleRange: string
  /** Lowest believable full fee (see header comment). */
  floor: number
  /** First-screen answer. Bold part first, then the rest. */
  answer: (C: string) => { bold: string; rest: string }
  costHeading: string
  costColumn: string
  costs: CostRow[]
  costNote: string
  sections: { h: string; p: string[] }[]
  faqs: (C: string) => Faq[]
}

export const TREATMENT_GUIDES: Record<string, TreatmentGuide> = {
  'braces-aligners': {
    short: 'braces',
    costTitle: 'Braces & Aligners Cost',
    titleRange: '₹25,000–₹2,50,000',
    floor: 5000,
    answer: C => ({
      bold: `Metal braces cost ₹25,000–₹50,000`,
      rest: ` for the full treatment in ${C}. Ceramic braces cost ₹45,000–₹70,000 and clear aligners ₹55,000–₹2,50,000. Most cases take 12–24 months.`,
    }),
    costHeading: 'Cost by Type of Braces',
    costColumn: 'Type',
    costs: [
      ['Metal braces', '₹25,000 – ₹50,000'],
      ['Self-ligating braces', '₹40,000 – ₹1,00,000'],
      ['Ceramic (tooth-coloured) braces', '₹45,000 – ₹70,000'],
      ['Lingual (behind the teeth) braces', '₹60,000 – ₹1,50,000'],
      ['Clear aligners', '₹55,000 – ₹2,50,000'],
    ],
    costNote: 'The fee is usually for the whole treatment. Ask whether X-rays, retainers and missed-appointment visits are included.',
    sections: [
      {
        h: 'Which Type Suits You?',
        p: [
          'Metal braces cost the least and work for almost every case, but they are the most visible. Ceramic braces work the same way and blend with your teeth. Lingual braces sit behind the teeth and are hidden, but cost more and take longer to get used to.',
          'Clear aligners are removable plastic trays, changed every 1–2 weeks. They suit mild to moderate crowding and gaps, and only work if worn 20–22 hours a day. Complex bite problems often still need braces.',
        ],
      },
      {
        h: 'How Long Does It Take?',
        p: [
          'Most braces and aligner treatments take 12 to 24 months, with a check-up every 4 to 8 weeks. After that you wear a retainer, usually at night, to stop the teeth moving back.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long does braces treatment take?`, a: `Usually 12 to 24 months. Simple spacing can finish sooner; severe crowding or bite problems can take longer. Your orthodontist gives an estimate after X-rays and models of your teeth.` },
      { q: `Are aligners better than braces?`, a: `Aligners are nearly invisible and removable, which makes eating and brushing easier. Braces handle complex cases more reliably and do not depend on you wearing them. The right choice depends on your case, so ask for both options at the check-up.` },
      { q: `What is the right age for braces?`, a: `A first orthodontic check around age 7 to 8 is useful, and most treatment is done between 11 and 15. Adults can get braces or aligners at any age if the teeth and gums are healthy.` },
      { q: `Do braces hurt?`, a: `Teeth feel sore for 3 to 5 days after the braces go on and after each tightening. Soft food and common painkillers help. Day to day, braces should not hurt.` },
      { q: `Can I pay for braces in EMI in ${C}?`, a: `Many ${C} clinics split the braces fee into monthly payments over the treatment. Look for dentists marked EMI on dentistIN or ask the clinic.` },
    ],
  },

  'teeth-whitening': {
    short: 'teeth whitening',
    costTitle: 'Teeth Whitening Cost',
    titleRange: '₹3,000–₹15,000',
    floor: 500,
    answer: C => ({
      bold: `In-clinic teeth whitening costs ₹5,000–₹15,000`,
      rest: ` per session in ${C}. Dentist-made take-home whitening trays cost ₹3,000–₹8,000. Results usually last 1–2 years.`,
    }),
    costHeading: 'Cost by Type of Whitening',
    costColumn: 'Type',
    costs: [
      ['In-clinic (laser or LED) whitening', '₹5,000 – ₹15,000'],
      ['Take-home trays from your dentist', '₹3,000 – ₹8,000'],
      ['Cleaning and polishing before whitening', '₹1,000 – ₹2,500'],
    ],
    costNote: 'Whitening works on natural teeth only. Crowns, fillings and veneers do not change colour.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'In-clinic whitening takes about an hour. The dentist protects your gums, applies a whitening gel and activates it with a light. Most people see teeth a few shades lighter after one session.',
          'Some sensitivity for a day or two is common. Avoid tea, coffee and coloured food for 48 hours after whitening to keep the result.',
        ],
      },
    ],
    faqs: C => [
      { q: `Is teeth whitening safe?`, a: `Yes, when done or supervised by a dentist. The dentist checks for cavities and gum problems first, and uses gel strengths that protect the enamel. Over-the-counter strips and charcoal powders are weaker or can be abrasive.` },
      { q: `How long does teeth whitening last?`, a: `Usually 1 to 2 years. Tea, coffee, smoking and coloured food make it fade sooner. A short touch-up with trays can keep the shade.` },
      { q: `Does teeth whitening cause sensitivity?`, a: `Mild sensitivity for 24 to 48 hours is common and goes away. A sensitivity toothpaste for a week before and after helps.` },
      { q: `Can whitening change the colour of crowns or fillings?`, a: `No. Whitening only lightens natural tooth enamel. Crowns, veneers and fillings may need replacing to match the new shade.` },
      { q: `Which clinics in ${C} do teeth whitening?`, a: `Most general dental clinics in ${C} offer whitening. Compare dentists below and check whether they publish a whitening fee.` },
    ],
  },

  'tooth-extraction': {
    short: 'tooth extraction',
    costTitle: 'Tooth Extraction Cost',
    titleRange: '₹500–₹6,000 per Tooth',
    floor: 200,
    answer: C => ({
      bold: `A simple tooth extraction costs ₹500–₹2,000`,
      rest: ` per tooth in ${C}. A surgical extraction (broken tooth or root) costs ₹3,000–₹6,000, and a wisdom tooth ₹4,000–₹15,000.`,
    }),
    costHeading: 'Cost by Type of Extraction',
    costColumn: 'Type',
    costs: [
      ['Simple extraction (visible, loose or decayed tooth)', '₹500 – ₹2,000'],
      ['Surgical extraction (broken tooth or root)', '₹3,000 – ₹6,000'],
      ['Wisdom tooth removal', '₹4,000 – ₹15,000'],
      ['Socket preservation (bone graft after extraction)', '₹5,000 – ₹15,000'],
    ],
    costNote: 'An X-ray (₹100–₹500) is usually needed first and may be charged separately.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'The area is numbed with local anaesthesia, so you feel pressure but not pain. A simple extraction takes 15 to 30 minutes. Bleeding stops within a few hours with gauze pressure.',
          'For the first 24 hours: no spitting, no straws, no smoking and no hot drinks, so the blood clot stays in place. Most people are back to normal in 2 to 3 days.',
        ],
      },
    ],
    faqs: C => [
      { q: `Is tooth extraction painful?`, a: `Not during the procedure, because the area is numbed. Some soreness for 2 to 3 days afterwards is normal and is managed with common painkillers.` },
      { q: `How long does healing take after an extraction?`, a: `The gum closes in about 1 to 2 weeks. The bone underneath takes 3 to 6 months to fill in fully.` },
      { q: `Should I replace an extracted tooth?`, a: `Yes, for most back teeth. A gap lets nearby teeth drift and tilt. Options are a bridge, a partial denture or a dental implant; ask your dentist before the extraction.` },
      { q: `Can a tooth be saved instead of extracted?`, a: `Often, yes. A root canal and crown can save many badly decayed teeth. Ask your dentist whether saving the tooth is possible before deciding.` },
      { q: `Can I get a tooth extracted on the same day in ${C}?`, a: `Usually yes for simple extractions, after a check-up and X-ray. Surgical and wisdom tooth extractions may be planned for a separate visit.` },
    ],
  },

  'dental-crowns': {
    short: 'dental crown',
    costTitle: 'Dental Crown Cost',
    titleRange: '₹2,000–₹15,000 per Tooth',
    floor: 1000,
    answer: C => ({
      bold: `A dental crown costs ₹2,000–₹15,000`,
      rest: ` per tooth in ${C}, depending on the material. Metal crowns start around ₹2,000, porcelain-fused-to-metal ₹4,000–₹8,000 and zirconia ₹8,000–₹15,000.`,
    }),
    costHeading: 'Cost by Crown Material',
    costColumn: 'Material',
    costs: [
      ['Metal crown', '₹2,000 – ₹4,000'],
      ['Porcelain-fused-to-metal (PFM)', '₹4,000 – ₹8,000'],
      ['Zirconia (metal-free)', '₹8,000 – ₹15,000'],
      ['All-ceramic / E-max', '₹12,000 – ₹20,000'],
    ],
    costNote: 'If the crown follows a root canal, ask for the total of both. Crowns on implants usually cost a little more.',
    sections: [
      {
        h: 'Which Crown Should You Choose?',
        p: [
          'Metal crowns are the strongest and cheapest but visible. PFM crowns look tooth-coloured and are a common middle choice. Zirconia is strong, metal-free and looks natural, which makes it popular for back teeth. E-max gives the most natural look for front teeth.',
          'A crown needs two visits: one to shape the tooth and take a scan or impression, and one to fit the crown about a week later. Same-day crowns are available at clinics with in-house milling.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long does a dental crown last?`, a: `Usually 10 to 15 years, often longer with good brushing and regular check-ups.` },
      { q: `Which crown is best for back teeth?`, a: `Zirconia and PFM crowns are both strong enough for chewing. Zirconia avoids the grey line at the gum that PFM can show over time.` },
      { q: `Do I need a crown after a root canal?`, a: `For back teeth, yes in most cases. A root canal leaves the tooth brittle and a crown protects it from cracking.` },
      { q: `Is getting a crown painful?`, a: `No. The tooth is numbed while it is shaped. Mild sensitivity for a few days is normal.` },
      { q: `How many visits does a crown take in ${C}?`, a: `Usually two visits about a week apart. Some ${C} clinics offer same-day crowns.` },
    ],
  },

  veneers: {
    short: 'veneers',
    costTitle: 'Veneers Cost',
    titleRange: '₹4,000–₹22,000 per Tooth',
    floor: 1500,
    answer: C => ({
      bold: `Veneers cost ₹4,000–₹22,000 per tooth`,
      rest: ` in ${C}. Composite veneers cost ₹4,000–₹8,000 per tooth and porcelain veneers ₹8,000–₹22,000. Most smiles need 6 to 8 veneers.`,
    }),
    costHeading: 'Cost by Type of Veneer',
    costColumn: 'Type',
    costs: [
      ['Composite veneer (per tooth)', '₹4,000 – ₹8,000'],
      ['Porcelain veneer (per tooth)', '₹8,000 – ₹22,000'],
      ['Ultra-thin / no-prep veneer (per tooth)', '₹15,000 and up'],
    ],
    costNote: 'Fees are per tooth. Multiply by the number of teeth planned, usually 6 to 8 for the visible smile.',
    sections: [
      {
        h: 'Composite or Porcelain?',
        p: [
          'Composite veneers are built directly on the tooth in one visit. They cost less and can be repaired, but stain and chip more easily and last about 4 to 7 years.',
          'Porcelain veneers are made in a lab and bonded on in a second visit. They resist stains, look more natural and last 10 to 15 years, but cost more and need a thin layer of enamel removed.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long do veneers last?`, a: `Composite veneers last about 4 to 7 years and porcelain veneers 10 to 15 years, with good care.` },
      { q: `Do veneers damage natural teeth?`, a: `Porcelain veneers need a thin layer of enamel removed, which is permanent. Composite and no-prep veneers remove little or none. Ask your dentist which applies to your plan.` },
      { q: `How many veneers do I need?`, a: `It depends on your smile. Many people get 6 to 8 on the upper teeth that show when smiling; some need only 1 or 2 to fix a chipped or stained tooth.` },
      { q: `Are veneers painful?`, a: `No. Preparing the teeth is done under local anaesthesia, and most people only notice mild sensitivity for a few days.` },
      { q: `Can I see a preview before getting veneers in ${C}?`, a: `Many ${C} clinics offer a digital smile design or a temporary mock-up so you can see the shape before the final veneers are made.` },
    ],
  },

  'teeth-cleaning': {
    short: 'teeth cleaning',
    costTitle: 'Teeth Cleaning Cost',
    titleRange: '₹1,000–₹3,500',
    floor: 300,
    answer: C => ({
      bold: `Teeth cleaning (scaling and polishing) costs ₹1,000–₹2,000`,
      rest: ` in ${C}. Deep scaling for heavy tartar costs ₹2,000–₹3,500. Most people need a cleaning every 6 months.`,
    }),
    costHeading: 'Cost by Type of Cleaning',
    costColumn: 'Type',
    costs: [
      ['Polishing only', '₹500 – ₹1,000'],
      ['Scaling and polishing (routine)', '₹1,000 – ₹2,000'],
      ['Deep scaling (heavy tartar)', '₹2,000 – ₹3,500'],
    ],
    costNote: 'If the gums are infected, deeper gum treatment may be needed. See gum treatment.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'An ultrasonic scaler removes tartar above and just below the gum line, then the teeth are polished. It takes 30 to 45 minutes and is not painful, though sensitive teeth may tingle.',
          'Gums can bleed a little for a day if they were inflamed. That settles as the gums heal.',
        ],
      },
    ],
    faqs: C => [
      { q: `How often should I get my teeth cleaned?`, a: `Every 6 months for most people. Smokers and people with gum disease may need it every 3 to 4 months.` },
      { q: `Does scaling damage the enamel?`, a: `No. Scaling removes hardened tartar, not enamel. Teeth may feel sensitive for a day or two.` },
      { q: `Will cleaning remove stains?`, a: `It removes surface stains from tea, coffee and tobacco. Deeper discolouration needs whitening.` },
      { q: `Why do my gums bleed during cleaning?`, a: `Bleeding usually means the gums are inflamed from tartar. It stops once the tartar is removed and the gums heal.` },
      { q: `Can I get a same-day cleaning in ${C}?`, a: `Usually yes. Most ${C} clinics do a check-up and cleaning in one visit.` },
    ],
  },

  'smile-makeover': {
    short: 'smile makeover',
    costTitle: 'Smile Makeover Cost',
    titleRange: '₹20,000–₹6,00,000',
    floor: 2000,
    answer: C => ({
      bold: `A smile makeover costs ₹20,000–₹6,00,000`,
      rest: ` in ${C}, depending on what is done. A few composite veneers or bonding cost ₹20,000–₹60,000; 6 to 8 porcelain veneers cost ₹80,000–₹2,00,000.`,
    }),
    costHeading: 'Typical Makeover Plans',
    costColumn: 'Plan',
    costs: [
      ['Whitening + bonding on a few teeth', '₹20,000 – ₹60,000'],
      ['6–8 porcelain veneers or crowns', '₹80,000 – ₹2,00,000'],
      ['Full-mouth veneers or crowns', '₹2,00,000 – ₹6,00,000'],
    ],
    costNote: 'These plan totals are built from typical per-tooth fees. Your plan and price depend on how many teeth are treated and the materials chosen.',
    sections: [
      {
        h: 'What a Smile Makeover Includes',
        p: [
          'A smile makeover combines treatments to change how your smile looks: whitening, veneers, crowns, gum shaping, braces or aligners, and replacing missing teeth.',
          'Most clinics start with photos and a digital smile design so you can see the planned result. Treatment can take from 2 visits to several months if braces are involved.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long does a smile makeover take?`, a: `From 1 to 2 weeks for veneers and whitening, to 6 to 18 months if braces or aligners are part of the plan.` },
      { q: `Can I see my new smile before treatment?`, a: `Yes. Many clinics offer a digital smile design or a temporary mock-up on your teeth before anything permanent is done.` },
      { q: `Is a smile makeover painful?`, a: `Most steps are done under local anaesthesia. Expect mild sensitivity for a few days after veneers or crowns.` },
      { q: `Can I pay for a smile makeover in EMI?`, a: `Many clinics offer EMI on larger plans. Look for dentists marked EMI on dentistIN or ask the clinic.` },
      { q: `How do I choose a dentist for a smile makeover in ${C}?`, a: `Ask to see before-and-after photos of their own cases, a written plan with per-tooth fees, and whether a mock-up is included.` },
    ],
  },

  'tooth-fillings': {
    short: 'tooth filling',
    costTitle: 'Tooth Filling Cost',
    titleRange: '₹800–₹2,500 per Tooth',
    floor: 300,
    answer: C => ({
      bold: `A tooth-coloured filling costs ₹800–₹2,500`,
      rest: ` per tooth in ${C}. A glass ionomer (GIC) filling costs ₹800–₹1,600. Large cavities may need an inlay or onlay at ₹3,000–₹10,000.`,
    }),
    costHeading: 'Cost by Type of Filling',
    costColumn: 'Type',
    costs: [
      ['Composite (tooth-coloured)', '₹800 – ₹2,500'],
      ['Glass ionomer (GIC)', '₹800 – ₹1,600'],
      ['Inlay or onlay (large cavity)', '₹3,000 – ₹10,000'],
    ],
    costNote: 'If the decay has reached the nerve, a filling is not enough and a root canal is needed.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'The dentist numbs the tooth if needed, removes the decay and fills the space. A single filling takes 20 to 40 minutes. You can eat normally once the numbness wears off.',
          'Composite matches your tooth colour and suits most cavities. GIC releases fluoride and is often used for children and near the gum line.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long does a filling last?`, a: `Composite fillings last about 5 to 10 years; GIC fillings a little less. Grinding and new decay around the edges shorten their life.` },
      { q: `Is getting a filling painful?`, a: `Small fillings often need no injection. Deeper ones are done under local anaesthesia, so you feel little or nothing.` },
      { q: `Can old silver fillings be replaced?`, a: `Yes, if they are cracked, leaking or you want a tooth-coloured look. Your dentist checks whether replacement is needed.` },
      { q: `Filling or root canal: how do I know?`, a: `If the decay is shallow, a filling works. Lingering pain to hot or cold, or pain at night, usually means the nerve is affected and a root canal is needed. An X-ray confirms it.` },
      { q: `Can I get a filling the same day in ${C}?`, a: `Yes. Most ${C} clinics do fillings at the first visit after a check-up.` },
    ],
  },

  dentures: {
    short: 'dentures',
    costTitle: 'Dentures Cost',
    titleRange: '₹5,000–₹45,000',
    floor: 1000,
    answer: C => ({
      bold: `A complete denture costs ₹9,000–₹25,000 per jaw`,
      rest: ` in ${C}, or ₹18,000–₹45,000 for both jaws. A removable partial denture costs ₹5,000–₹15,000. Implant-supported dentures cost ₹50,000–₹2,00,000 or more.`,
    }),
    costHeading: 'Cost by Type of Denture',
    costColumn: 'Type',
    costs: [
      ['Removable partial denture', '₹5,000 – ₹15,000'],
      ['Complete denture, one jaw', '₹9,000 – ₹25,000'],
      ['Complete dentures, both jaws', '₹18,000 – ₹45,000'],
      ['Implant-supported denture (per jaw)', '₹50,000 – ₹2,00,000+'],
    ],
    costNote: 'Flexible and premium denture materials cost more. Ask whether adjustments after fitting are included.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'Making dentures takes 4 to 5 visits over 2 to 4 weeks: impressions, bite records, a trial fitting and the final fit. Expect a few adjustment visits in the first month.',
          'New dentures feel bulky at first. Speech and chewing usually settle in 2 to 4 weeks. Implant-supported dentures do not slip and feel closer to natural teeth.',
        ],
      },
    ],
    faqs: C => [
      { q: `How long do dentures last?`, a: `Usually 5 to 8 years. The gums and bone change shape over time, so dentures need relining or replacing.` },
      { q: `Will dentures feel loose?`, a: `Lower complete dentures often feel loose. Denture adhesive helps; two implants under the lower denture make it snap in firmly.` },
      { q: `Can I eat normally with dentures?`, a: `Most foods, after a few weeks of practice. Start with soft food cut into small pieces.` },
      { q: `Partial denture, bridge or implant?`, a: `A partial denture is the cheapest and removable. A bridge is fixed but needs the teeth next to the gap prepared. An implant replaces the tooth without touching others but costs the most.` },
      { q: `How many visits do dentures take in ${C}?`, a: `Usually 4 to 5 visits over 2 to 4 weeks, plus adjustment visits after fitting.` },
    ],
  },

  'gum-treatment': {
    short: 'gum treatment',
    costTitle: 'Gum Treatment Cost',
    titleRange: '₹2,000–₹25,000',
    floor: 500,
    answer: C => ({
      bold: `Gum treatment costs ₹2,000–₹25,000`,
      rest: ` in ${C}, depending on how advanced the gum disease is. Deep cleaning (scaling and root planing) costs ₹2,000–₹6,000 for the full mouth; gum surgery costs ₹4,000–₹10,000 per section of the mouth.`,
    }),
    costHeading: 'Cost by Type of Gum Treatment',
    costColumn: 'Type',
    costs: [
      ['Deep cleaning (scaling and root planing), full mouth', '₹2,000 – ₹6,000'],
      ['Laser gum treatment', '₹5,000 – ₹15,000'],
      ['Flap surgery (per quarter of the mouth)', '₹4,000 – ₹10,000'],
      ['Gum graft (per site)', '₹10,000 – ₹25,000'],
    ],
    costNote: 'Your dentist measures gum pockets first to decide which treatment you need.',
    sections: [
      {
        h: 'Signs You May Need Gum Treatment',
        p: [
          'Bleeding when brushing, swollen or red gums, bad breath that does not go away, gums pulling back from the teeth, or loose teeth are signs of gum disease.',
          'Early gum disease (gingivitis) is reversed with cleaning and better brushing. Advanced gum disease (periodontitis) needs deep cleaning and sometimes surgery to stop bone loss.',
        ],
      },
    ],
    faqs: C => [
      { q: `Is gum treatment painful?`, a: `Deep cleaning and surgery are done under local anaesthesia. Expect tender gums for a few days afterwards.` },
      { q: `Can gum disease be cured?`, a: `Early gum disease can be fully reversed. Advanced gum disease can be controlled, but lost bone does not fully grow back, so regular maintenance visits are needed.` },
      { q: `How many visits does deep cleaning take?`, a: `Usually 1 to 2 visits, often doing half the mouth at a time, with a review after 4 to 6 weeks.` },
      { q: `Does gum disease affect general health?`, a: `It is linked with diabetes and heart disease, and in pregnancy with preterm birth. Treating the gums helps blood sugar control in people with diabetes.` },
      { q: `Who treats gum disease in ${C}?`, a: `General dentists treat early gum disease. Advanced cases are often referred to a periodontist (gum specialist).` },
    ],
  },

  'kids-dentistry': {
    short: "children's dental treatment",
    costTitle: 'Kids Dentist Cost',
    titleRange: '₹300–₹5,000',
    floor: 100,
    answer: C => ({
      bold: `A child's dental check-up costs ₹300–₹800`,
      rest: ` in ${C}. Fluoride application and sealants cost ₹500–₹1,500 each; a root canal on a baby tooth (pulpectomy) costs ₹2,000–₹5,000.`,
    }),
    costHeading: 'Common Treatments for Children',
    costColumn: 'Treatment',
    costs: [
      ['Check-up and consultation', '₹300 – ₹800'],
      ['Fluoride application', '₹500 – ₹1,500'],
      ['Pit and fissure sealant (per tooth)', '₹500 – ₹1,500'],
      ['Baby tooth root canal (pulpectomy)', '₹2,000 – ₹5,000'],
      ['Stainless steel crown (per tooth)', '₹1,500 – ₹4,000'],
    ],
    costNote: 'A pedodontist (children’s dentist) may charge a little more than a general dentist.',
    sections: [
      {
        h: 'When Should a Child First See a Dentist?',
        p: [
          'By the first birthday or when the first tooth appears, then every 6 months. Early visits catch decay while it is small and help children get comfortable with the dentist.',
          'Baby teeth matter: they hold space for adult teeth and help with chewing and speech. Decay in baby teeth can cause pain and infection, so it should be treated.',
        ],
      },
    ],
    faqs: C => [
      { q: `At what age should my child first visit a dentist?`, a: `By age 1 or when the first tooth comes in, then every 6 months.` },
      { q: `Do baby teeth need fillings if they will fall out?`, a: `Yes, in most cases. Untreated decay in baby teeth causes pain and infection and can damage the adult tooth underneath.` },
      { q: `What are dental sealants?`, a: `A thin protective coat on the chewing surfaces of back teeth that keeps food and bacteria out of deep grooves. They are usually placed on adult molars around ages 6 and 12.` },
      { q: `How can I make my child less scared of the dentist?`, a: `Start visits early, keep them positive, and choose a dentist used to treating children. Pedodontists are trained in this.` },
      { q: `Are there children's dentists in ${C}?`, a: `Yes. Many ${C} clinics treat children and some have a pedodontist. Compare dentists below.` },
    ],
  },

  'emergency-dental': {
    short: 'emergency dental care',
    costTitle: 'Emergency Dentist Cost',
    titleRange: '₹300–₹3,000 First Visit',
    floor: 100,
    answer: C => ({
      bold: `An emergency dental visit costs ₹300–₹1,000`,
      rest: ` for the consultation in ${C}. Pain-relief treatment on the same visit usually costs ₹1,000–₹3,000. Some clinics charge extra at night or on Sundays.`,
    }),
    costHeading: 'Common Emergency Treatments',
    costColumn: 'Treatment',
    costs: [
      ['Emergency consultation', '₹300 – ₹1,000'],
      ['Opening a painful tooth for relief', '₹1,000 – ₹3,000'],
      ['Re-cementing a loose crown', '₹500 – ₹1,500'],
      ['Repairing a broken tooth (temporary)', '₹1,000 – ₹3,000'],
    ],
    costNote: 'Full treatment, such as a root canal or extraction, is charged at the normal fee for that treatment.',
    sections: [
      {
        h: 'What Counts as a Dental Emergency?',
        p: [
          'Severe toothache, a swollen face or jaw, a knocked-out or broken tooth, bleeding that will not stop, or a lost crown or filling with pain.',
          'Go to a hospital emergency department if swelling spreads to the eye or neck, or you have trouble breathing or swallowing.',
        ],
      },
      {
        h: 'Knocked-Out Tooth: What to Do',
        p: [
          'Pick it up by the crown, not the root. Rinse briefly without scrubbing, and put it back in the socket if you can, or keep it in milk. See a dentist within an hour for the best chance of saving it.',
        ],
      },
    ],
    faqs: C => [
      { q: `Are dentists open on Sunday in ${C}?`, a: `Some ${C} clinics keep Sunday hours. Use the open-now filter on the full dentist list, or call the clinic before going.` },
      { q: `What can I take for a toothache until I see a dentist?`, a: `Common painkillers such as paracetamol or ibuprofen, taken as directed, and a cold pack on the cheek. Do not put aspirin on the gum.` },
      { q: `Will the dentist remove the tooth in an emergency?`, a: `Not always. Often the dentist relieves the pain by opening and cleaning the tooth, and plans a root canal to save it.` },
      { q: `Is a swollen face an emergency?`, a: `Yes. Facial swelling from a tooth infection needs prompt treatment. If it spreads towards the eye or neck, go to a hospital.` },
      { q: `How do I find an emergency dentist in ${C}?`, a: `See the dentists below, check their timings, and call ahead to confirm they can see you now.` },
    ],
  },

  'dental-xray': {
    short: 'dental X-ray',
    costTitle: 'Dental X-Ray Cost',
    titleRange: '₹100–₹5,000',
    floor: 50,
    answer: C => ({
      bold: `A single-tooth dental X-ray (IOPA) costs ₹100–₹300`,
      rest: ` in ${C}. A full-mouth OPG X-ray costs ₹300–₹800 and a 3D CBCT scan ₹2,000–₹5,000.`,
    }),
    costHeading: 'Cost by Type of X-Ray',
    costColumn: 'Type',
    costs: [
      ['IOPA (one or two teeth)', '₹100 – ₹300'],
      ['OPG (full mouth, panoramic)', '₹300 – ₹800'],
      ['CBCT (3D scan, part or full jaw)', '₹2,000 – ₹5,000'],
    ],
    costNote: 'Many clinics include an IOPA in the consultation or treatment fee.',
    sections: [
      {
        h: 'Which X-Ray Will You Need?',
        p: [
          'An IOPA shows one or two teeth in detail and is used for root canals and checking decay. An OPG shows all the teeth and jaws in one picture and is used for wisdom teeth, braces and general planning.',
          'A CBCT is a 3D scan used to plan implants, complex wisdom tooth removal and some root canals.',
        ],
      },
    ],
    faqs: C => [
      { q: `Are dental X-rays safe?`, a: `Yes. Digital dental X-rays use very low radiation, much less than a chest X-ray. Tell the dentist if you might be pregnant.` },
      { q: `Do I need an OPG or a CBCT?`, a: `An OPG is enough for most check-ups, braces and simple wisdom teeth. A CBCT is used when 3D detail is needed, such as for implants.` },
      { q: `Can I get an OPG without a dentist's referral?`, a: `Many imaging centres need a dentist's prescription. Ask the clinic or centre before going.` },
      { q: `How long does a dental X-ray take?`, a: `An IOPA takes seconds; an OPG or CBCT takes under a minute. Results are usually ready the same day.` },
      { q: `Where can I get a dental X-ray in ${C}?`, a: `Many ${C} clinics have IOPA and OPG machines in-house, and CBCT is available at larger clinics and imaging centres. See the dentists below.` },
    ],
  },

  'wisdom-tooth': {
    short: 'wisdom tooth removal',
    costTitle: 'Wisdom Tooth Removal Cost',
    titleRange: '₹2,000–₹15,000 per Tooth',
    floor: 500,
    answer: C => ({
      bold: `Wisdom tooth removal costs ₹2,000–₹15,000`,
      rest: ` per tooth in ${C}. A fully erupted wisdom tooth costs ₹2,000–₹5,000 to remove; an impacted one that needs surgery costs ₹7,000–₹15,000.`,
    }),
    costHeading: 'Cost by How Difficult the Tooth Is',
    costColumn: 'Type',
    costs: [
      ['Fully erupted (simple)', '₹2,000 – ₹5,000'],
      ['Partly erupted (surgical)', '₹4,500 – ₹10,000'],
      ['Impacted, under bone (surgical)', '₹7,000 – ₹15,000'],
    ],
    costNote: 'An OPG or CBCT X-ray is needed first to see the roots and nerve, and may be charged separately.',
    sections: [
      {
        h: 'What to Expect',
        p: [
          'The area is numbed. A simple removal takes 20 to 30 minutes; a surgical one 45 to 60 minutes, sometimes with stitches.',
          'Swelling peaks on day 2 to 3 and settles within a week. Eat soft, cool food, avoid straws and smoking, and follow the medicine plan your dentist gives you.',
        ],
      },
    ],
    faqs: C => [
      { q: `Do all wisdom teeth need to be removed?`, a: `No. Wisdom teeth that are fully erupted, healthy and easy to clean can stay. Removal is advised for pain, repeated gum infection, decay, or damage to the tooth in front.` },
      { q: `Is wisdom tooth removal painful?`, a: `Not during the procedure, because of local anaesthesia. Expect soreness and swelling for 3 to 5 days afterwards.` },
      { q: `How long does recovery take?`, a: `Most people are back to work in 2 to 3 days. Full healing of the socket takes a few weeks.` },
      { q: `What is dry socket?`, a: `Severe pain 2 to 4 days after removal when the blood clot is lost. Not smoking and not using straws lowers the risk. See your dentist if it happens.` },
      { q: `Who removes impacted wisdom teeth in ${C}?`, a: `General dentists remove simple ones. Impacted teeth are often removed by an oral surgeon. See the dentists below.` },
    ],
  },
}

/** "₹25,000" */
export function inr(n: number) {
  return `₹${n.toLocaleString('en-IN')}`
}

/** Today's date in India, e.g. "14 Dec 2026". */
export function todayIST() {
  return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

/** Published fees at or above the floor, sorted. */
export function believableFees(values: (number | null | undefined)[], floor: number) {
  const all = values.filter((f): f is number => typeof f === 'number' && f > 0)
  const kept = all.filter(f => f >= floor).sort((a, b) => a - b)
  return { kept, dropped: all.length - kept.length }
}

export function feeStats(kept: number[]) {
  if (!kept.length) return null
  const mid = Math.floor(kept.length / 2)
  const median = kept.length % 2 ? kept[mid] : Math.round((kept[mid - 1] + kept[mid]) / 2)
  return { min: kept[0], max: kept[kept.length - 1], median, n: kept.length }
}

// Fair card order: no dentist (including team accounts) is pinned on top.
// Dentists who publish a believable fee for this treatment come first, then
// the rest; inside each group the order is shuffled once a day (India date),
// so it is stable for a day and the same for every visitor.
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function fairOrder<T extends { id: string; _feeFrom: number | null }>(list: T[]): T[] {
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const key = (d: T) => hash(`${day}:${d.id}`)
  return [...list].sort((a, b) => {
    const af = a._feeFrom !== null ? 0 : 1
    const bf = b._feeFrom !== null ? 0 : 1
    return af - bf || key(a) - key(b)
  })
}
