# Form answers

Every kind of application-form question, and what Romva puts there. **Rule**
means it is fixed in `apply-fill.js` (filled the same way on every form);
**Profile** means it comes from the romva.space Profile; **Resume** means
ChatGPT writes it from this application's Resume and the job post (with the
instructions in `helpers.js`). When a screenshot shows a question answered
wrong, its right answer is added here and to the code, with a version bump.

General rules:
- A box you (or the site) already filled is not changed, except the few
  marked "replaced" below.
- "I don't wish to answer" is chosen only for a question that has no answer
  here; never for EEO, work authorisation, sponsorship or relocation.
- Misspelt labels count too ("Vetaran Status" is the veteran question).
- A question that does not say what it asks ("Please check one of the boxes
  below:") is answered from what its options are about.

## 1. Name and contact

| Question / box | Answer | By |
|---|---|---|
| First name, last name, full / legal name | the Profile's | Profile |
| Preferred name, nickname | the first name | Rule |
| What is the phonetic spelling of your name? | the full name (never the phone) | Rule |
| Middle name | left empty | Rule |
| Suffix (list or box) | **Sr** | Rule |
| Prefix (Mr., Dr.…) | not set yet (see section 12) | — |
| Email | the Profile's (replaced if the site filled another) | Profile |
| Phone | the Profile's; with a +1 country picker beside it, without +1 (replaced if the site filled another) | Profile |
| LinkedIn Profile (text box) | https://www.linkedin.com/in/jonathan-bai-77636676/ (was left empty when the Profile had none) | Rule |
| GitHub | https://github.com/jonathan0724 | Rule |
| Portfolio / personal website | https://jonathan.dev | Rule |
| X / Twitter (only a box that asks for it) | https://twitter.com/jonathanbai | Rule |
| Facebook (only a box that asks for it) | https://www.facebook.com/jonathanbai | Rule |
| A link inside a written answer | never | Rule |

## 2. Address and location

| Question / box | Answer | By |
|---|---|---|
| Address Line 1 | the Profile's address | Profile |
| City | **Millbrae** (replaced if the site filled another, e.g. "Francisco"; set again if the site puts it back) | Rule |
| State / Province (list) | **California** (found in long lists that draw only part of their options) | Rule |
| Postal / ZIP code | the Profile's (replaced if the site filled another) | Profile |
| Country, Place / Country of residence | **United States** | Rule |
| Location, current location, "where are you based?" | **Millbrae, California, United States** (suggestions: Millbrae, else San Francisco Bay Area, else San Francisco) | Rule |
| Time zone | **Pacific** (America/Los_Angeles); a time zone the site guessed is chosen again | Rule |
| Have you lived / do you reside in the US (for N years)? | **Yes** | Rule |
| "We only hire in AZ, CA, CO … WA or WV. Do you live and work in one of these states?" (codes or full names) | **Yes** when California is in the list, else **No** | Rule |
| Willing to relocate? | **No** | Rule |
| Preferred / desired work location | from the job post | Resume |

## 3. How you found the job, and this company

| Question | Answer | By |
|---|---|---|
| How did you hear about us? (list) | **Jobright**, else **Indeed**, else a job board, LinkedIn, "Online", else "Other"; never a job fair, event or referral | Rule |
| How did you hear about us? (typed) | **Jobright AI** | Rule |
| Were you referred by an employee? | **No** | Rule |
| Referrer's name / email | never written; **N/A** where required or where it says "type N/A" | Rule |
| Previously employed by *company*? / current or former employee? / worked here before? | **No** | Rule |
| Know anyone who works here? / relatives, family, friends employed here? / related to an employee? | **No** | Rule |
| "If yes to the previous question… if no, list N/A" | **N/A** | Rule |
| Why do you want to work here? / why this role? | 2 to 4 plain sentences from the Resume and the job post | Resume |

## 4. Work authorisation, citizenship, clearance

| Question | Answer | By |
|---|---|---|
| Are you legally authorized to work in the United States? | **Yes, US Citizen** (a plain Yes / No list: **Yes**) | Rule |
| Any list with an option naming U.S. citizen | that option | Rule |
| Will you now or in the future require sponsorship? | **No** | Rule |
| Authorized to work *without* sponsorship? | **Yes** | Rule |
| Do you require authorization / a visa / a work permit? | **No** | Rule |
| Source of your right to work | **Citizen** (Citizen or permanent resident) | Rule |
| Citizenship / country of citizenship / nationality | **U.S. Citizen** / **United States** | Rule |
| Dual citizenship, other citizenships | left empty | Rule |
| Citizen or resident of Cuba, Iran, North Korea, Russia, Syria… (OFAC / export control) | **No** | Rule |
| Comments about your legal status / work authorisation | *I am a U.S. citizen, authorized to work in the United States without sponsorship.* | Rule |
| Security clearance level held | **Secret** | Rule |
| Do you hold an active security clearance? / able to obtain one? | **Yes** | Rule |
| Active Top Secret / TS/SCI / polygraph? | **No** (willing to obtain one: Yes) | Resume |

## 5. Current job and work history

| Question / box | Answer | By |
|---|---|---|
| Current company / employer | **Airbnb** (replaced if the site filled another) | Rule |
| Current job title | the top job's title on this application's Resume | Resume |
| Work Experience N: Job Title | that job's title on the Resume; only when empty | Resume |
| Work Experience N: Company | that job's company on the Resume (Work Experience 2: **PayPal**); only when empty | Resume |
| Work Experience N: Location | **Millbrae, CA, USA**; only when empty | Rule |
| Work Experience / Employment: Start date month, Start date year, End date month, End date year | that job's own dates on the Resume; only when empty; **never** the availability date | Resume |
| Years of experience (overall, with a skill) | from the Resume | Resume |
| Do you have experience with X? (Yes / No) | truthfully, from the Resume | Resume |
| Remote work experience | from the Resume | Resume |

## 6. Education

| Question | Answer | By |
|---|---|---|
| School / University / College / School Name / Institution (list, type-to-search box, or text box) | **University of California - Berkeley** (whatever the list calls it: "University of California, Berkeley", "UC Berkeley"; never Berkeley College, Berkeley City College or Berkeley Extension); a type-to-search box gets it typed and the suggestion picked; only when empty | Rule |
| Degree / Degree type / Highest degree / Highest level of education / Education level | **Bachelor's Degree** (in the list's words: "Bachelor's", "Bachelors", "BS"); only when empty | Rule |
| Do you have a bachelor's (undergraduate, 4-year, college) degree (or higher)? | **Yes** (a master's / PhD, or a degree in a named field, is answered from the Resume) | Rule |
| Field of study / major / discipline, graduation year | from the Resume | Resume |
| Overall college GPA (list or box) | **3.8** (a list of ranges: the one holding 3.8) | Rule |
| Is your GPA at least 3.0? | **Yes** | Resume |
| Are you a student (full- or part-time)? | **No** | Rule |
| Primary / native language | **English** | Rule |
| Secondary / other language | left empty | Rule |

## 7. Availability, pay, working hours

| Question | Answer | By |
|---|---|---|
| Start date / when can you start? / availability to start | **tomorrow**, or the **next Monday** when today is Thursday to Sunday (picked in the calendar); not a past job's "Start date month / year" | Rule |
| Notice period; "How much notice would you need to give to your current employer?" | the Profile's notice period, else **2 weeks** (never the company's name) | Profile |
| How quickly are you looking to start a new role? | **Immediately** | Rule |
| Desired salary / compensation expectations | the middle of the posted range (for $120,000–$180,000: **150000**); none posted: **150000**; a plain number | Resume |
| Can you work from where you live? (remote) | **Yes** | Rule |
| When can you work? / preferred hours / shift preference | **I'm flexible** | Rule |
| Overlap with a U.S. team's working day | **4 hours or more** | Rule |
| Availability for interviews | from the Resume, or left empty | Resume |

## 8. Files and long answers

| Box | Answer | By |
|---|---|---|
| Resume / CV upload (box, button, or "Choose a file or drop it here") | this application's Resume PDF (Alt+R puts it in now) | Rule |
| "Résumé*" over a dashed "Drop or select (.doc / .docx / .pdf)" area ("The résumé will be parsed to fill in the application details") | this application's Resume PDF; the accented title counts as Resume | Rule |
| Cover letter upload | this application's cover letter PDF | Rule |
| Photo / profile picture / headshot upload (or a box that takes images only) | the applicant's photo (`photo.jpg` in the extension, 800×600 JPEG); never put in a Photo ID, licence or passport box | Rule |
| "Résumé" text box / "Paste your resume" | the Resume as text | Rule |
| Cover letter text box | the cover letter text | Rule |
| Additional information, any other free-text question | 2 to 4 plain sentences, no links | Resume |

## 9. Consents and tick boxes

| Question | Answer | By |
|---|---|---|
| Text messages (SMS) about the application | **Yes, I consent** | Rule |
| Electronic Signature (a list) | **I consent** | Rule |
| Data Protection Act (a list) | **I agree** | Rule |
| GDPR Acknowledgement (a list, only "I acknowledge/accept") | **I acknowledge/accept** | Rule |
| I confirm the information is true / accept the privacy notice / terms | **Yes** (ticked) | Resume |
| Newsletters, marketing, job alerts | **No** | Resume |

## 10. Background

| Question | Answer | By |
|---|---|---|
| Convicted of a felony / misdemeanor / criminal record? | **No** | Rule |
| Are you over the age of 18 years old? / at least 18 / 21? / 18 or older? / of legal working age? (list, radios or YES / NO buttons) | **Yes** ("Are you under 18?": **No**) | Rule |
| Current age / age range | **30-39** | Rule |

## 11. Voluntary self-identification (EEO)

| Question | Answer | By |
|---|---|---|
| Gender identity / "Please select your gender." | **Man** / **Male** | Rule |
| Race / ethnicity / "Please select the ethnicity which most accurately describes how you identify yourself." | **South Asian** (else Asian (Not Hispanic or Latino), **Asian (United States of America)** on Workday, Asian) | Rule |
| Hispanic or Latino? | **No** | Rule |
| Sexual orientation | **Heterosexual** | Rule |
| Transgender? | **No** | Rule |
| LGBTQ+? | **No** | Rule |
| Disability / Workday's "Please check one of the boxes below:" | **No, I do not have a disability and have not had one in the past** | Rule |
| Veteran / "Vetaran Status" / Military status | **I am not a veteran** (I AM NOT A VETERAN; I am not a protected veteran; a Yes / No list: **No**) | Rule |
| Which communities do you belong to? | **Parent** only | Rule |

## 12. Not set yet: tell Romva your answer

These come up on application forms but have no fixed answer. Today ChatGPT
decides from the Resume, or the form's "I don't wish to answer" is chosen,
or the box is left for you.

| Question | Today |
|---|---|
| Willing to undergo a background check / drug screen? | ChatGPT decides |
| Valid driver's license / reliable transportation? | ChatGPT decides |
| Willing to travel (and how much)? | ChatGPT decides |
| Able to work on-site / hybrid / in the office N days a week? | ChatGPT decides |
| Willing to work overtime, weekends, nights? | ChatGPT decides |
| Employment type wanted (full-time, contract, part-time)? | ChatGPT decides |
| Have you applied to this company before? | ChatGPT decides |
| Bound by a non-compete or non-solicitation agreement? | ChatGPT decides |
| Pronouns | "I don't wish to answer" if offered, else ChatGPT |
| Prefix / title (Mr.) | "I don't wish to answer" if offered, else ChatGPT |
| Phone type (mobile / home) | ChatGPT decides |
| Military spouse / dependent? | ChatGPT decides |
| Government official, or related to one? | ChatGPT decides |
| Date of birth, SSN, references, emergency contact | left empty for you |
