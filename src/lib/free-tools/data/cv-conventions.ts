/**
 * CV conventions by destination — common practice, not a rule every employer
 * or university follows. Each entry says what is usual and where that comes
 * from; the CV Studio shows it as guidance and never blocks the student.
 *
 * Sources were read by Nextwise on 24 December 2026 (official portals and
 * university careers services). Maintenance: review yearly.
 */
export type CvCountry = "DE" | "NL" | "IE" | "FR" | "SE" | "DK";

export type CvConvention = {
  country: CvCountry;
  name: string;
  length: string;
  /** Pages above which the Studio shows a gentle warning. */
  maxPages: number;
  photo: string;
  personalDetails: string;
  structure: string;
  tips: string[];
  /** Personal details the Studio offers for this country (others are hidden). */
  offerDateOfBirth: boolean;
  offerNationality: boolean;
  /** Warn when the student includes the date of birth. */
  discourageDateOfBirth: boolean;
  /** A profile/summary at the top is usual. */
  profileUsual: boolean;
  sources: { label: string; url: string; publisher: string }[];
};

export const CV_CONVENTIONS_CHECKED_ON = "24 December 2026";

export const CV_CONVENTIONS: Record<CvCountry, CvConvention> = {
  DE: {
    country: "DE",
    name: "Germany",
    length: "One to two pages.",
    maxPages: 2,
    photo: "Optional. Still common in Germany, but no employer may require one; leaving it out is acceptable, especially for international and tech employers.",
    personalDetails: "Name and contact details. Date of birth and nationality are optional; leave out marital status and religion.",
    structure: "A tabular CV (tabellarischer Lebenslauf): month and year on the left, newest first, with no unexplained gaps.",
    tips: ["Give month and year for every entry.", "Explain gaps of more than a few months (e.g. language course, job search).", "Applications are usually sent as one PDF by email or through a careers portal."],
    offerDateOfBirth: true,
    offerNationality: true,
    discourageDateOfBirth: false,
    profileUsual: false,
    sources: [
      { label: "Make it in Germany — Your application", url: "https://www.make-it-in-germany.com/en/working-in-germany/job/application", publisher: "Federal Government portal for skilled workers" },
      { label: "deutschland.de — Tips on applying for a job in Germany", url: "https://www.deutschland.de/en/topic/business/tips-on-applying-for-a-job-in-germany", publisher: "deutschland.de (Federal Foreign Office)" },
    ],
  },
  NL: {
    country: "NL",
    name: "Netherlands",
    length: "Usually one to two A4 pages; an academic CV can be longer.",
    maxPages: 2,
    photo: "Practice varies: some employers expect a small photo, many international and tech employers do not. Optional.",
    personalDetails: "Name, email, phone and LinkedIn. Date of birth is optional.",
    structure: "Clear, scannable sections; most relevant experience first; send it as a PDF with your name in the file name.",
    tips: ["Keep only experience that is relevant to the role.", "Use bullet points rather than long paragraphs.", "Name the file with your name, e.g. 'Firstname-Lastname-CV.pdf'."],
    offerDateOfBirth: true,
    offerNationality: true,
    discourageDateOfBirth: false,
    profileUsual: true,
    sources: [
      { label: "Wageningen University — CV guide & checklist", url: "https://wur.nl/en/show/cv-guide-checklist.htm", publisher: "Wageningen University & Research" },
      { label: "Radboud University — Curriculum vitae tips & tricks", url: "https://www.ru.nl/publish/pages/856492/curriculum_vitae_-_tips_tricks.pdf", publisher: "Radboud University" },
    ],
  },
  IE: {
    country: "IE",
    name: "Ireland",
    length: "No more than two A4 pages (one is fine early in your career).",
    maxPages: 2,
    photo: "Not expected — do not include a photo unless the role requires it.",
    personalDetails: "Contact details only. Leave out date of birth, age, marital status and nationality unless the job requires them.",
    structure: "Reverse chronological, with a short profile at the top and achievements under each role.",
    tips: ["Start bullet points with an action verb.", "Use Irish/British spelling (organised, programme).", "Referees are often listed at the end, or 'available on request'."],
    offerDateOfBirth: false,
    offerNationality: false,
    discourageDateOfBirth: true,
    profileUsual: true,
    sources: [
      { label: "Trinity College Dublin Careers — CVs", url: "https://tcd.ie/Careers/graduates/applying/cvs.php", publisher: "Trinity College Dublin" },
      { label: "gradireland — CV checklist", url: "https://gradireland.com/careers-advice/cvs-applications-and-tests/cv-checklist", publisher: "gradireland" },
    ],
  },
  FR: {
    country: "FR",
    name: "France",
    length: "Usually one page, especially for students and recent graduates; two for senior or academic profiles.",
    maxPages: 1,
    photo: "Optional. Seen more often than in Ireland or the Netherlands; leaving it out is acceptable.",
    personalDetails: "Name and contact details. Age and nationality are optional; mention your work permit status if you are not an EU citizen.",
    structure: "Concise sections, newest first; language levels stated clearly.",
    tips: ["Aim for one page.", "State language levels (e.g. French B2, English C1).", "Write the CV in the language of the job advert."],
    offerDateOfBirth: true,
    offerNationality: true,
    discourageDateOfBirth: false,
    profileUsual: true,
    sources: [
      { label: "The American University of Paris — Le CV en français", url: "https://www.aup.edu/sites/default/files/download/Academics/academic-resources/internships/Le%20CV%20en%20franc%CC%A7ais%20nov%2018.pdf", publisher: "The American University of Paris" },
      { label: "Europass — Create your CV", url: "https://europass.europa.eu/en", publisher: "European Union" },
    ],
  },
  SE: {
    country: "SE",
    name: "Sweden",
    length: "Usually one to two pages.",
    maxPages: 2,
    photo: "Common but not required. If you include one, use a natural, professional-looking photo.",
    personalDetails: "Name and contact details. Leave out religion and salary expectations.",
    structure: "Tailored to the job, with a short personal introduction; balanced and factual in tone.",
    tips: ["Tailor the CV to each job.", "If you are learning Swedish, say so.", "Keep the tone factual — neither boastful nor modest."],
    offerDateOfBirth: true,
    offerNationality: true,
    discourageDateOfBirth: false,
    profileUsual: true,
    sources: [
      { label: "Øresunddirekt — How to write an application for a job in Sweden", url: "https://oresunddirekt.dk/en/find-a-job-in-sweden/how-to-look-for-a-job-in-sweden/how-to-write-a-good-application-when-applying-for-a-job-in-sweden", publisher: "Øresunddirekt (public information service)" },
      { label: "SLU Career — Writing your CV and cover letter", url: "https://student.slu.se/en/study-support/slu-career/completing-an-application", publisher: "Swedish University of Agricultural Sciences" },
    ],
  },
  DK: {
    country: "DK",
    name: "Denmark",
    length: "Usually one to two pages.",
    maxPages: 2,
    photo: "Very common, but your choice. If you include one, use a recent, professional portrait.",
    personalDetails: "Name, contact details and LinkedIn; never your CPR or passport number.",
    structure: "A personal profile at the top that lists your strongest qualifications for this job, then experience and education.",
    tips: ["In the profile, list your top qualifications for this job — not your career goals.", "Describe responsibilities and outcomes factually.", "Keep your LinkedIn profile consistent with the CV."],
    offerDateOfBirth: true,
    offerNationality: true,
    discourageDateOfBirth: false,
    profileUsual: true,
    sources: [
      { label: "Workindenmark — Your CV", url: "https://workindenmark.dk/job-search-in-denmark/your-cv", publisher: "Workindenmark (Danish Agency for Labour Market and Recruitment)" },
      { label: "Workindenmark — A good personal profile counts", url: "https://workindenmark.dk/job-search-in-denmark/your-cv/a-good-personal-profile-counts", publisher: "Workindenmark" },
    ],
  },
};

export const CV_COUNTRY_OPTIONS = (Object.keys(CV_CONVENTIONS) as CvCountry[]).map((c) => ({ value: c, label: CV_CONVENTIONS[c].name }));
