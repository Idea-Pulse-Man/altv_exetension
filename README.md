# Romva Apply — Alt+V (Chrome extension)

Fills in job application forms for your romva.space applications, in your
normal Chrome, with your Profile, your Resume and cover letter, and your own
signed-in ChatGPT for the form's own questions. **It never submits**: you
check each form and click Submit yourself.

This is the only place forms are filled: the desktop agent (`resume_agent`)
and the Resume extension (`resume_extension`) only make Resumes.

## Install

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this `altv` folder.
3. Click the extension's icon and paste the **Romva token** for your Profile
   (the Super Admin makes it on romva.space → **Tokens**; it is shown once).
   No romva.space sign-in is needed: the extension acts as that Profile only,
   whoever is signed in to romva.space in this Chrome. The popup's *Profile*
   line shows whose token it is. Sign in to **chatgpt.com** in this Chrome too;
   **Sign in to ChatGPT** in the popup opens the ChatGPT login.
4. Refresh any romva.space tab that was already open, so the Apply button can
   reach the extension.
5. Check the key: click the extension's icon. The header shows **Alt+V**. If it
   says *not set* (another extension already uses Alt+V), set it at
   `chrome://extensions/shortcuts` → *Romva Apply* → *Fill in the application
   form on this tab*. The other keys are set there too: **Alt+S** (*Stop
   filling this tab (or start again)*), **Alt+R** (*Upload the Resume and
   cover letter on this tab*) and **Alt+A** (*Answer the question you are
   in*). If a key does nothing (another extension already uses it), set it there.

## Use

### 1. Apply button

On the romva.space **Applications** page, click a row's **Apply** button
(the paper plane in *Actions*). The job's page opens in a new tab and, once
the application form shows:

- **Files first:** this application's Resume and cover letter PDFs are
  attached, each in its own box: the box titled *Cover letter* gets the cover
  letter, even when the title sits above its "Drop or select" area, and the
  box titled *Résumé* (with or without accents) gets the Resume, also a
  dashed "Drop or select (.doc / .docx / .pdf)" area (named as
  in your Resume folder, e.g.
  `Jonathan_Bai_Curai_Health_resume.pdf`). They come from romva.space with the
  application, so it does not matter which computer made them. They are
  attached once the page has finished loading (Greenhouse sets up its upload
  in the background; a file given before that fails with *Cannot read
  properties of undefined (reading 'uploadFile')*). If the site still says the
  upload failed, the file is given again every 4 seconds for about 30 seconds;
  after that the banner asks you to attach it yourself. Then it waits 8 seconds: many sites
  (Lever, Ashby…) read the Resume and fill name, phone, current company… from
  it, so the form matches the Resume. Only the fields still empty are filled
  after that.

- **From the Profile:** name, email, phone, LinkedIn, GitHub and website
  (LinkedIn is always https://www.linkedin.com/in/jonathan-bai-77636676/,
  GitHub https://github.com/jonathan0724 and the portfolio /
  personal website https://jonathan.dev; a field asking for an X / Twitter
  account gets https://twitter.com/jonathanbai and one asking for Facebook gets
  https://www.facebook.com/jonathanbai, no other field does),
  location and address, current company and title, the cover letter box,
  work authorisation, sponsorship, relocation, and the voluntary EEO
  questions, wherever the site left them empty. Current company and title
  is always **Airbnb** (a different company the site filled in, e.g. read off
  the Resume, is replaced once); the title is the top job on this application's Resume.
  - **Phone and email** are always the Profile's: a different number or
    email the site filled in itself is replaced (once; your own edits after
    that are kept). With a country-code picker (🇺🇸 +1) beside the box, the
    number goes in without +1 (`2133492206`); a phone box alone gets
    `+12133492206`.
  - **Location / current location** is always **Millbrae, California,
    United States** (set in the extension, whatever the Profile says; a
    separate City / State / Country box gets Millbrae / California / United
    States). In a box that suggests places as you type, *Millbrae* is typed
    and its suggestion picked; a list without Millbrae (a fixed list of metro
    areas) gets *San Francisco Bay Area*, else *San Francisco*. A location
    the site filled in with somewhere else is chosen again, once.
    "Willing to relocate", "preferred work location" and the like are not
    your location.
  - **Place of Residence / Country of residence** is **United States**: in a
    box that suggests as you type, *United States* is typed and its
    suggestion clicked (typed text alone is often not taken as a choice).
- **Résumé as text:** a box that wants the Resume pasted (a "Résumé" box under
  a text toolbar, "Paste your resume") gets it as text: name and contact, then
  the summary, skills and each job (title, company, bullets) of this
  application's Resume. A cover letter box gets the letter, and "Comments
  about your legal availability to work" gets *I am a U.S. citizen,
  authorized to work in the United States without sponsorship.* Any other
  question in a text editor is answered by ChatGPT.
- **By ChatGPT:** every question still open (text boxes, drop-downs, radios,
  tick boxes, Yes/No buttons, boxes that suggest as you type) is answered
  from the Resume and the job post, in short plain answers. In a box that
  suggests as you type, the answer is typed and the matching suggestion
  clicked. A small ChatGPT window opens and closes by itself.
- **Fixed answers:** relocation **No**; sponsorship **No** ("require authorization to work" **No**;
  "authorized / legally allowed to work without sponsorship" **Yes**); convicted of a felony / criminal record **No**;
  lived in the US (for the last N years) **Yes**; college GPA **3.8** (a list of ranges: the one holding 3.8);
  School **University of California - Berkeley** (picked from the list, or typed and its suggestion picked),
  Degree / highest level of education **Bachelor's Degree**, "do you have a bachelor's degree?" **Yes**;
  remote work: works from where you live **Yes**, time zone **Pacific
  (America/Los_Angeles)** (a time zone the site filled in from the computer's
  clock, e.g. America/Chicago, is chosen again, once), when can you work
  **I'm flexible**, overlap with a U.S. team's day **4 hours or more**; text messages
  (SMS) about the application **Yes, I consent**; authorised to
  work **Yes** ("source of your right to work": *Citizen or permanent
  resident*); a country list without the United States: **Other** (its
  "please specify" box gets United States); citizenship **U.S. Citizen** (country of citizenship: United
  States); full-time / part-time student **No**; primary language
  **English** (a secondary language is left empty); start date / availability
  to start is **tomorrow**, or the **next Monday** when today is Thursday to
  Sunday (picked in the site's calendar; interview, hours and shift
  availability are not dates); OFAC / export control ("a citizen or resident
  of Cuba, Iran, North Korea, Russia, Syria…?") **No**; "If yes to the
  previous question… if no, list N/A" **N/A**; salary is the middle of the posted range, or **150000** when
  none is given; "how did you hear about us" is **Jobright AI**, else **Indeed**, else a job
  board (a job board option, **LinkedIn**, Glassdoor…, "Online" /
  "Company website"), never Job Fair or a referral; a referrer's name is never written (a required referrer box, or
  one that says "If No, type N/A", gets **N/A**).
- **This company:** "Have you previously been employed by …?", "Are you a
  current or former employee?", "Do you know anyone who works here?", "Do you
  have relatives or friends employed by …?" and "Were you referred by an
  employee?" are all **No**.
- **Address:** City **Millbrae** and State **California** (also when the site
  filled the City from the Resume with somewhere else, such as "Francisco",
  and again if it puts that back; California is found in long State lists
  that draw only part of their options), with the Profile's address and
  postal code.
- **Work Experience entries** ("Work Experience 1", "Work Experience 2"…):
  a box the site already filled is never changed. An empty Location gets
  **Millbrae, CA, USA**; an empty Job Title or Company gets that job's own
  title and company from the Resume (by ChatGPT), never the current company.
  Its dates ("Start date month", "Start date year", "End date") are that
  job's dates from the Resume, never the availability date.
- **Photo:** an upload box for a photo ("Photo", "Profile picture",
  "Headshot", or one that takes images only) gets `photo.jpg` from the
  extension folder, on Alt+V and on Alt+R. A Photo ID, licence or passport
  box never does. To change the photo, replace `photo.jpg` and reload the
  extension.
- **Every confirmed answer** is listed in [ANSWERS.md](ANSWERS.md).
- **EEO / demographic questions** have fixed answers (set in the extension,
  whatever the Profile says), in every kind of answer box (drop-down,
  type-to-search and "mark all that apply" lists, radios, tick boxes, Yes/No
  buttons), in the form's own words:
  - gender identity: **Man** (*Male*)
  - racial / ethnic background: **South Asian** (else *Asian (Not Hispanic or
    Latino)*, *Asian*); Hispanic or Latino: **No**
  - sexual orientation: **Heterosexual**; transgender: **No**
  - disability: **No** (also Workday's "Please check one of the boxes below:",
    whose tick boxes say what it is about: *No, I do not have a disability and
    have not had one in the past*)
  - veteran: **No, I am not a veteran or active member** (*I am not a
    protected veteran*…)
  - current age / age range: **30-39**; "Are you over the age of 18?", "at least 18 / 21?" (also YES / NO buttons): **Yes**
  - "Which of the following communities do you belong to?": **Parent** only
  - US Government security clearance: an active **Secret** clearance. "What
    level of clearance do you hold?" (text box or list) is **Secret**; "Do you
    hold an active security clearance?" is **Yes**; a question about Top
    Secret / TS/SCI alone is left to ChatGPT, which knows it is Secret

  A question that only shows up after another is answered (Greenhouse's
  *Please identify your race*, once *Hispanic/Latino?* is No) is answered
  in the same pass.

  Any other question offering "I don't wish to answer" gets that option,
  except work authorisation, sponsorship and relocation.
- A field you have already filled is never changed. A question still empty
  after ChatGPT answered (the page redrew the box, or the answer did not fit)
  is asked once more; after that it is left empty for you. If ChatGPT itself
  could not answer (signed out), it tries again a minute later.

A banner at the bottom right of the page (drag it anywhere; it stays there on
every page until you double-click it to put it back) says what was filled and what is
happening now, with a tag at the top right:

| Tag | Meaning |
| --- | --- |
| **WORKING** (amber) | still going: the **Romva** row says *Filling the form…* or *Waiting for the site to read your Resume…*; the **ChatGPT** row says *Waiting for Romva…* or *Answering 3 question(s)… 0:42* (time so far) |
| **RETRYING** (red) | ChatGPT could not answer (the reason is shown, e.g. signed out); it tries again when the countdown ends |
| **FINISHED** (green) | Romva is done filling and ChatGPT answered (*Answered 3 of 3*) or had nothing to answer; *N left for you* counts questions still empty after two answers |
| **STOPPED** (grey) | you pressed **Stop** (or Alt+S): nothing more is typed, picked or asked on this tab, and its ChatGPT window is closed |

**Stop / Start:** the banner's **■ Stop** button, or **Alt+S**, stops filling
this tab at once; what is already in the form stays. **▶ Start** (or Alt+S
again) fills it again from the start, the same as Alt+V. Once it is
FINISHED, the button says **↻ Start again**. A stopped tab stays stopped on
the form's next pages until you start it.

Pressing Alt+V again, or a new page of the form, starts the status again.

### 2. Sites that need a sign-in or a new account

If the job's page shows a password box, or has no form and says "Sign in" /
"Create account", **nothing is touched**. The tab stays open, the banner says
so, and the job is listed under *Waiting for you to sign in* in the popup (the
icon shows how many are waiting).

### 3. Alt+V

Sign in (or sign up) yourself, go to the application form, and press
**Alt+V**. The form is filled for that job as in step 1, with ChatGPT answering
the questions.

- The key works in any tab. The job is the one this tab, or the tab that
  opened it, was opened for; else the waiting job on the same site; else the
  one the page names (the company in the site's address or on the page),
  among the waiting jobs, the open ones and the Drafts ready on romva.space.
- When that is not clear, the banner lists jobs to choose from. **Nothing is
  touched until you choose.**
- On a sign-in page the key only says so; sign in first.
- Press Alt+V again on any page of a form (the next step of a multi-step form,
  say) to fill it again.
- **Fill this tab** in the popup does the same as the key.

### 4. Alt+R: upload the Resume and cover letter here

When Romva did not attach the files (a page that also asks you to create a
login, a step that shows its upload later), press **Alt+R** on that page:

- Every upload box on the page gets its file now: the Resume where the page
  says resume, the cover letter where it says cover letter. Also on a page
  with a password box, and also a box that already has a file.
- A page that wants the Resume as text (a "Résumé" box under a text
  toolbar): the Resume is pasted there as text.
- A page with no upload box yet, only buttons (**My Computer** / Google Drive
  / Dropbox, **Upload**, **Browse**…): Romva presses *My Computer* (or
  *Upload*) under the Resume heading, and under the Cover letter heading, and
  hands the site the PDF instead of opening the file picker.
- A drop area with no button of its own (**Choose a file or drop it here**,
  *Drag and drop your resume here*, *Upload a file or drag and drop*): Romva
  clicks it, and when that opens no file box, drops the PDF on it as a drag
  from the desktop would.
- The banner says what was attached, and what had no place on the page.

### 5. Alt+A: answer the question you are in

Click into a question (its text box, its list, one of its radio buttons or
tick boxes) and press **Alt+A**:

- One with a fixed answer (location, Place of Residence, work authorisation,
  sponsorship, EEO, text messages, name, email, phone…) is answered at once.
- Any other is sent to ChatGPT with the job post and your Resume, and its
  answer is typed in or selected, **replacing** what is there. The banner says
  *Asking ChatGPT…*, then the answer.
- It works on any page, also one Romva left alone (a sign-in page) or one you
  stopped.

Alt+R and Alt+A need to know the job: a tab opened with the Apply button, or
one where you pressed Alt+V, is known; otherwise press Alt+V first.

### After you submit

When the page says the application was sent ("Thank you for applying",
"Your application has been submitted"…), the application's status on
romva.space becomes **Applied** and the tab closes by itself. Only a **Draft**
is changed: a status you set yourself is kept. If the status cannot be
changed (signed out, romva.space unreachable), the tab stays open, the banner
and the popup say so, and you change it on the Applications page. Closing a tab yourself also stops it being filled,
and changes nothing on romva.space.

## Notes

- Ready jobs are Drafts from the last 14 days with a job link and their Resume
  and cover letter made (`GET /api/auto-make/apply/next`). The Apply button works
  for any application with a job link.
- Jobs waiting for a sign-in are remembered for 14 days.
- If ChatGPT is signed out, the banner says it could not answer and it tries
  again a minute later. Click the extension's icon → **Sign in to ChatGPT**,
  log in, and the next try goes through.
- The extension needs access to all sites, to fill forms on any job site.
- *Romva Resume Maker* (`resume_extension`) makes the Resumes; this extension
  does Apply. They can be installed together.
- The Resume maker's AIs (each line of its Start window, the cover letter too):
  ChatGPT, Claude, DeepSeek, Gemini and, since 3.8.0, Grok (grok.com). Grok must
  be signed in: signed out, grok.com takes the message but shows a "Sign up"
  card instead of an answer, so the maker waits for a sign-in as with the
  others. Grok asks with its own default model (no switches).
- The Resume maker (`maker.js`) never keeps more ChatGPT / Claude / Gemini /
  DeepSeek / Grok tabs than chats running ("Resumes at once", 1–3; 3.7.2): before each
  new chat, after each one ends and every minute while it works, an AI tab in
  an ordinary window that is not a running chat's is closed. Kept: one tab to
  sign in while it waits for that, the tab you are looking at, and the form
  questions' ChatGPT windows (popups).

## Files

| File | |
| --- | --- |
| `manifest.json` | Manifest V3; the `fill-form` command (Alt+V) |
| `background.js` | the Apply button, filling the tabs, sign-in pages, the key, ChatGPT |
| `helpers.js` | the ChatGPT prompt for the form's questions, matching a page to its job |
| `apply-fill.js` | runs in the job page (and its form frames): fills, reads questions, types answers, the banner |
| `chatgpt.js` | runs in the ChatGPT window: sends the prompt, reads the answer |
| `site-bridge.js` | runs on romva.space: passes the Apply button to the extension |
| `popup.html`, `popup.js` | the popup |
| `photo.jpg` | the applicant's photo, for a form that asks for one |
| `ANSWERS.md` | every form question whose right answer was confirmed, and what Romva puts there |
