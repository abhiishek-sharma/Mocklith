import { buildJobFitProfile } from "./job-fit";
import { jobNoun } from "./interview-jd";

/** Read the parts of a resume by its headings and dates. Everything returned is copied from the text. */
export interface ResumeRole { role: string; company: string; duration: string; highlights: string[] }
export interface ResumeParts {
  skills: string[];
  roles: ResumeRole[];
  projects: { name: string; description: string }[];
  education: string[];
}

type Section = "skills" | "work" | "projects" | "education" | "other";

const before = String.raw`(?:[\p{L}&'’-]+,?\s+){0,3}`;
const plain = String.raw`(?:(?:professional|work|career|employment|clinical|technical|tech|selected|key|core|main|relevant|personal|academic|further|other|additional|past|previous|current|earlier|recent|web|design|computer|digital)\s+(?:(?:&|and)\s+)?){0,2}`;
const more = String.raw`(?:\s*(?:&|and|\/|,|of)\s*[\p{L} ]{3,30}|\s+(?:details|history|summary|held|set|stack))?\s*:?`;
const headings: [RegExp, Section][] = [
  // Checked first, so that "volunteer experience" and "work permit details" are not jobs.
  [new RegExp(`^(?:volunteer\\w*|community|interests?|hobbies|activities|references|referees|awards?|achievements?|honou?rs|publications?|talks?|languages?|links|declaration|other|contact|personal (?!projects?)[\\p{L}]+|(?:career|professional|personal|executive)?\\s*(?:summary|profile|objective|statement|about(?: me)?))${more.replace("history", "work|experience|history")}$`, "iu"), "other"],
  [new RegExp(`^(?:${before}projects?|open source|side work|(?:selected|personal|own|freelance) work|portfolio|things i(?:'|’)?ve (?:made|built)|apps?(?: (?:on|i) [\\p{L} ]+)?)${more}$`, "iu"), "projects"],
  // "Tidewater Systems" and "Brea High School" are names, so these nouns need a plain adjective or none.
  [new RegExp(`^(?:${before}(?:skills?|toolkit|competen(?:ces?|cy|cies|t skills)|expertise|strengths|proficienc(?:y|ies))|${plain}(?:tools?|toolbox|technologies|methods|software|(?:tech )?stack|systems|languages (?:and|&) tools)|things i (?:know|use)[\\p{L} ]*|what i (?:know|use))${more}$`, "iu"), "skills"],
  [new RegExp(`^(?:${before}(?:experience|employment|work|internships?)|${plain}(?:history|positions?|roles|jobs|career)|where(?: i(?:'|’)?ve worked| i worked)?)${more}$`, "iu"), "work"],
  [new RegExp(`^(?:${before}(?:education(?:al)?|qualifications?|certifications?|certificates?)|${plain}(?:licen[cs]es?|training|courses|degrees?|registrations?|academics?|credentials|school|schooling|study|studies))${more}$`, "iu"), "education"],
];

// English month names, and the ones that differ in French, German, Spanish and Portuguese.
const month = String.raw`(?:jan|feb|fev|fév|mar|mär|apr|avr|abr|may|mai|jun|juin|juil|jul|aug|août|ago|sep|set|oct|okt|out|nov|dec|déc|dez|dic|ene)\p{L}*\.?,?`;
const point = String.raw`(?:(?:19|20)\d{2}-\d{2}|(?:${month}\s*['’]?|\d{1,2}\s?[/.]\s?)?(?:19|20)\d{2}|${month}\s*['’]\d{2})`;
const range = new RegExp(String.raw`\(?\s*(${point}\s*(?:-|–|—|to|until|till)+\s*(?:${point}|present|current|now|today|ongoing|till date|to date|date|heute|aujourd['’]hui|presente|actualidad|atual)|(?:since)\s+${point})\s*\)?`, "iu");
const bullet = /^\s*(?:[•*▪●◦‣·>➤➢➔▸▶◆★✓–—-]|\d+[.)])\s+/u;
const degree = /\b(?:b\.?\s?(?:e|tech|sc|com|a|ed|arch|pharm|ba|ca|n|fa|eng)\b\.?|m\.?\s?(?:tech|sc|com|a|ed|ba|ca|phil|eng|s|des|fa)\b\.?|bachelor\w*|master\w*|mba|ph\.?\s?d|doctorate|diploma|degree|associate of|certifi\w+|certificate|class (?:x|xii|10|12)|hsc|ssc|cbse|icse|gcse|a[- ]levels?|foundation level|licen[cs]e\w*|registered|registration|inżynier|licence|btech|bsc|msc|rn\b|pgdm|acls|bls|cpa|acca)\b/i;
const detail = /^(?:relevant|coursework|modules?|gpa|cgpa|grade|thesis|dissertation|percentage|score|activities|honou?rs|(?:19|20)\d{2}|\d{1,2}\/|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|expected)/i;
const speech = /^(?:english|hindi|german|french|spanish|dutch|polish|portuguese|italian|arabic|kannada|tamil|telugu|marathi|bengali|gujarati|punjabi|malayalam|urdu|mandarin|chinese|japanese|korean|irish|yoruba|igbo|hausa|swahili|russian|turkish|vietnamese|thai|czech|ukrainian|swedish|danish|norwegian|finnish)\b/i;
const personal = /\b(?:communicat\w*|team ?work|team player|leadership|problem[- ]solving|time management|attention to detail|hard ?working|quick learner|interpersonal|adaptab\w*|self[- ]motivated|creativ\w*|critical thinking|multi ?tasking|punctual\w*|fluent|native|beginner|currently learning|learning)\b/i;

function headingOf(line: string): Section | null {
  const text = line.trim().replace(/^(?:\d{1,2}[.)]?\s)?[^\p{L}\d]*/u, "").replace(/[\s=*_~#–—-]+$/, "");
  // A heading is a label: short, with no figures and no full stop.
  if (text.length > 50 || /[\d.!?@]/.test(text)) return null;
  // Two languages can share a heading: "Berufserfahrung / Work experience".
  const names = [text, ...text.split(/\s+\/\s+/)];
  return names.map(name => headings.find(([pattern]) => pattern.test(name))?.[1]).find(Boolean) ?? null;
}

/** Keep the person's own word unless it is just another spelling of a known skill. */
function skillNames(item: string): string[] {
  const text = item.replace(/\s*\([^)]*\)?/g, "").replace(/^(?:and|basic|advanced|good|strong|some|a (?:little|bit of))\s+/i, "").replace(/[.\s]+$/, "").trim();
  if (text.length < 1 || text.length > 60 || personal.test(item) || speech.test(text)) return [];
  const known = buildJobFitProfile(text).skills;
  const size = text.split(/[\s/]+/).length;
  if (known.length && (known.length > 1 || size <= known[0].split(/\s+/).length + 1)) return known;
  // "React Native" and "SQL Server" are not React and SQL.
  return size <= 6 && /\p{L}/u.test(text) ? [text] : known;
}

function listed(line: string): string[] {
  // Columns copied from a table arrive with wide gaps between them.
  return line.split(/\s{3,}|\t/).flatMap(column => {
    const body = column.replace(bullet, "").replace(/^[\p{L}\s&/,'-]{2,40}:\s*/u, "");
    // A comma inside brackets belongs to the item: "Excel (pivots, macros)".
    return body.split(/[,;|•·](?![^(]*\))|\s[–—/-]\s/);
  }).flatMap(item => {
    // "AWS (S3, Glue)" names three things. "Excel (pivots, macros)" names one.
    const inside = /\(([^)]*,[^)]*)\)/.exec(item)?.[1].split(",").map(part => part.trim()) ?? [];
    return [...skillNames(item), ...(inside.every(part => /^\p{Lu}/u.test(part)) ? inside.flatMap(skillNames) : [])];
  });
}

const place = /^(?:remote|hybrid|on[- ]site|[A-Z]{2}|india|usa?|uk|united (?:states|kingdom)|canada|germany|ireland|australia|singapore|uae|netherlands|poland|nigeria|kenya|france|spain|portugal|brazil)$/i;
const department = /^(?:HR|IT|QA|R&D|accounts|sales|marketing|operations|finance|platform|purchase|production|logistics|engineering|growth|payments|procurement|customer (?:service|support|success))$/i;
const clean = (text: string) => text.replace(/^[\s,|·•()–—-]+|[\s,|·•(–—:-]+$/g, "").replace(/\s+/g, " ").trim();

/** Tell the job title from the employer. Titles name an occupation. */
function headline(parts: string[]): { role: string; company: string } {
  // On lines of their own a dash belongs to the title: "Assistant Manager - Accounts".
  const pieces = parts.flatMap(part => part.split(parts.length > 1 ? /\s*\|\s*|\s{3,}|\t|\s+·\s+/ : /\s*\|\s*|\s+[–—-]+\s+|\s{3,}|\t|\s+·\s+/)).map(clean).filter(Boolean);
  const at = pieces.findIndex(piece => /\S\s(?:at|@)\s\S/i.test(piece));
  if (at >= 0) {
    const [role, ...rest] = pieces[at].split(/\s(?:at|@)\s/i);
    return { role: clean(role), company: clean(rest.join(" at ")) };
  }
  // "Senior Executive - HR": the part after the dash is a department, not an employer.
  const team = pieces.findIndex((piece, i) => i > 0 && department.test(piece) && titleNoun.test(pieces[i - 1]));
  if (team > 0) pieces.splice(team - 1, 2, `${pieces[team - 1]} - ${pieces[team]}`);
  if (pieces.length === 1 && !titleNoun.test(pieces[0])) return { role: "", company: clean(pieces[0].split(/\s*,\s*/)[0]) };
  let index = pieces.findIndex(piece => titleNoun.test(piece) && !/\b(?:pvt|ltd|llc|inc|gmbh|limited|plc|corp)\b/i.test(piece));
  if (index < 0) index = 0;
  let role = pieces[index] ?? "";
  let company = pieces.filter((piece, i) => i !== index && !place.test(piece))[0] ?? "";
  // "Data Analyst, Rive-Claire School Board, Montréal"
  const split = role.split(/\s*,\s*/);
  if (!company && split.length > 1) {
    const first = Math.max(0, split.findIndex(piece => titleNoun.test(piece)));
    role = split[first];
    company = split.filter((piece, i) => i !== first && !place.test(piece))[0] ?? "";
    if (first === split.length - 1 && first > 0) company = split.slice(0, first).filter(piece => !place.test(piece))[0] ?? company;
  }
  return { role: clean(role), company: clean(company) };
}

export function readResume(text: string): ResumeParts {
  const lines = text.split(/\r?\n/).map(line => line.trimEnd().replace(/^(\s*[\p{L}\d &/.-]{2,30}?)\s+:\s/u, "$1: "));
  const parts: ResumeParts = { skills: [], roles: [], projects: [], education: [] };
  let section: Section = "other";
  let start = 0;
  const sections: { section: Section; lines: string[] }[] = [{ section, lines: [] }];
  lines.forEach((line, index) => {
    const inline = /^\s*([\p{L} &/]{4,40}):\s+(\S.*)$/u.exec(line);
    const named = inline ? headingOf(inline[1]) : null;
    if (inline && named === "skills") {
      // "Skills: Python, SQL" is a section of one line, and may wrap.
      sections.push({ section: "skills", lines: [inline[2]] });
      section = "skills"; start = index;
      return;
    }
    if (inline && named === "projects") {
      sections.push({ section: "projects", lines: [inline[2]] }, { section, lines: [] });
      return;
    }
    const apart = !index || !lines[index - 1].trim() || line === line.toUpperCase() || /:$/.test(line);
    const heading = line.trim() && !inline && apart ? headingOf(line) : null;
    // "Projects" can also be a bullet or a skill. A heading stands alone and has text below it.
    if (heading && !bullet.test(line) && lines.slice(index + 1).some(next => next.trim())) {
      section = heading; start = index;
      sections.push({ section, lines: [] });
      return;
    }
    if (section === "skills" && start === index - 1 && !line.trim()) start = index;
    sections.at(-1)!.lines.push(line);
  });

  for (const { section: kind, lines: body } of sections) {
    if (kind === "skills") {
      const joined: string[] = [];
      for (const line of body) {
        // "I wrote data quality checks." under a skills line is a sentence about work, not a skill.
        if (/^\s*(?:I|We|My|Our)\b/.test(line)) continue;
        // A list that runs on ends in a comma, or starts in the middle of an item.
        if (joined.length && line.trim() && (/,\s*$/.test(joined.at(-1)!) || /^\s*[a-z]/.test(line) && !/:/.test(line) && joined.at(-1)!.length > 50)) joined[joined.length - 1] += " " + line.trim();
        else if (line.trim()) joined.push(line.trim());
      }
      parts.skills.push(...joined.filter(line => !/^languages?\s*:/i.test(line) || !speech.test(line.split(":")[1].trim())).flatMap(listed));
    } else if (kind === "work") readRoles(body, parts.roles);
    else if (kind === "projects") readProjects(body, parts.projects);
    else if (kind === "education") {
      for (const line of body) {
        const value = clean(line.replace(bullet, ""));
        if (value.length > 3 && value.length < 160 && (degree.test(value) || !detail.test(value) && !/[.;]$/.test(line.trim()) && value.split(/\s+/).length > 1)) parts.education.push(value);
      }
    }
  }
  // Without headings, dated lines still show the jobs.
  if (!parts.roles.length && !sections.some(part => part.section === "work")) readRoles(sections[0].lines, parts.roles);
  parts.skills = [...new Map(parts.skills.map(skill => [skill.toLowerCase(), skill])).values()].slice(0, 50);
  parts.roles = parts.roles.slice(0, 12);
  parts.projects = parts.projects.slice(0, 8);
  parts.education = [...new Set(parts.education)].slice(0, 12);
  return parts;
}

const titleNoun = new RegExp(`${jobNoun.source}|\\b(?:partner|trainee|apprentice|head|clerk|cashier|receptionist|founder|owner|president|cto|ceo|cfo|professor|fellow|volunteer|artist|author|journalist|SDE I+)\\b`, "i");
const labels = /^\s*(?:\d+[.)]\s*)?(?:(company|employer|organi[sz]ation|hospital|school|firm|(?:name of )?(?:the )?(?:company|employer|organi[sz]ation))|(role|designation|position|(?:job )?title)|(duration|period|dates?|tenure))\s*[:–-]\s*(\S.*)$/i;
const ends = /(?<!\b(?:inc|ltd|co|corp|llc|pvt))[.;]$/i;

/** Turn "Company: …", "Role: …" and "Duration: …" lines into one line for each job. */
function withoutLabels(body: string[]): string[] {
  const out: string[] = [];
  let job: { company?: string; role?: string; dates?: string } = {};
  for (const line of body) {
    const found = labels.exec(line);
    if (!found) { out.push(line); continue; }
    const kind = found[1] ? "company" : found[2] ? "role" : "dates";
    if (job[kind]) job = {};
    job[kind] = found[4].trim();
    if (job.company && job.role && job.dates) { out.push("", `${job.role} | ${job.company} | ${job.dates}`); job = {}; }
  }
  return out;
}

function readRoles(lines: string[], roles: ResumeRole[]) {
  const body = withoutLabels(lines);
  let used = -1;
  let employer = "";
  body.forEach((line, index) => {
    const dates = range.exec(line);
    if (!dates || (bullet.test(line) && line.length > 90)) return;
    // An employer on a line of its own can stand above several jobs.
    for (let i = used + 1; i < index; i++) {
      const text = body[i].trim();
      if (text && !body[i - 1]?.trim() && !body[i + 1]?.trim() && !bullet.test(body[i]) && text.length <= 70 && !ends.test(text) && !range.test(text) && !titleNoun.test(text.split(",")[0])) employer = clean(text.split(/\s*[,|]\s*/)[0]);
    }
    const rest = line.replace(dates[0], "   ").trim();
    const own = clean(rest);
    const above: string[] = [];
    // The title and employer stand on the line itself or on the one or two lines above it.
    for (let i = index - 1; i > used && above.length < 2; i--) {
      const text = body[i].trim();
      if (!text) { if (above.length || i < index - 1) break; continue; }
      if (bullet.test(body[i]) || text.length > 90 || ends.test(text) || range.test(text)) break;
      above.unshift(text);
    }
    const next = body.slice(index + 1).find(text => text.trim()) ?? "";
    const below = !bullet.test(next) && next.length <= 90 && !ends.test(next.trim()) && !range.test(next) && next.trim() ? [next.trim()] : [];
    let source = own.length > 2 && !place.test(own) ? [rest] : above;
    let { role, company } = headline(source);
    if (source[0] === rest && (!company || !titleNoun.test(role))) {
      // The line has one of the two. The other is next to it.
      const beside = [...above.slice(-1), ...below].filter(text => text !== own);
      const wanted = beside.find(text => titleNoun.test(role) ? !titleNoun.test(text.split(/[,|–—-]/)[0]) && !/^\p{Ll}/u.test(text) : titleNoun.test(text));
      if (wanted) { source = [...source, wanted]; ({ role, company } = headline(titleNoun.test(role) ? [role, wanted.split(/\s*[,|]\s*/)[0]] : [wanted, company || role])); if (!role) role = clean(wanted); }
    }
    if (!own && !above.length && below.length) {
      // Dates first, then the title, then perhaps the employer.
      const third = body.slice(index + 1).filter(text => text.trim())[1]?.trim() ?? "";
      const short = third.length <= 50 && !ends.test(third) && !range.test(third) && !bullet.test(third);
      ({ role, company } = headline(short && !/,/.test(below[0]) ? [below[0], third] : below));
      if (short && third && !company) company = clean(third.split(/\s*[,|]\s*/)[0]);
    }
    // "Acme   2022 – Present" with the title under it, whatever the title is called.
    if (own && !role && below.length) role = clean(below[0]);
    // "Director of Engineering, Platform" under a line that names the employer.
    const parent = above.at(-1);
    if (own && role && source[0] === rest && parent && !titleNoun.test(parent) && /^[^,|–—]+,\s*[^,|–—]+$/.test(own) && titleNoun.test(own)) {
      role = own; company = clean(parent.split(/\s*[,|]\s*/)[0]);
    }
    if (!company && employer) company = employer;
    if (!role || role.length > 100 || (!titleNoun.test(role) && !company)) return;
    if (/\b(?:career break|sabbatical|parental leave|maternity|gap year)\b/i.test(`${role} ${company}`)) { used = index; return; }
    // The city after the employer is not part of its name.
    company = company.replace(/,\s*(?!(?:inc|ltd|llc|pvt|limited|gmbh)\b).+$/i, "");
    // The next job may sit under the same employer.
    if (company) employer = company;
    const highlights: string[] = [];
    for (let i = index + 1; i < body.length && highlights.length < 4; i++) {
      const text = body[i].trim();
      if (range.test(text)) break;
      if (bullet.test(body[i])) highlights.push(clean(text.replace(bullet, "")));
      else if (highlights.length && text && /^[a-z(]/.test(text)) highlights[highlights.length - 1] += " " + text;
      else if (!highlights.length && text.length > 60) highlights.push(text);
    }
    roles.push({ role, company, duration: clean(dates[1]), highlights });
    used = index;
  });
}

function readProjects(body: string[], projects: { name: string; description: string }[]) {
  let previous = "";
  body.forEach((line, index) => {
    const text = line.trim();
    if (!text) { previous = ""; return; }
    const next = body[index + 1] ?? "";
    const plainText = text.replace(bullet, "").replace(/^project\s*(?:\d+|name|title)?\s*[:–-]\s*/i, "");
    const [name, ...rest] = plainText.split(/\s*(?::|\||\s[–—-]\s|\()\s*/);
    const label = /^(?:https?|www\.|client|role|responsibilit\w+|duration|team size|environment|description|built|used|made|wrote|trained|tools?|tech(?:nolog\w+)?|stack|link)\b/i;
    const isName = name.length >= 2 && name.length <= 60 && !/[.!?,;]$/.test(name) && !label.test(name) && name.split(/\s+/).length <= 8;
    // A name opens a block, follows a finished sentence or stands before its own description.
    const starts = !previous || /[.]$/.test(previous) && (/^\S/.test(line) || /^\p{Lu}/u.test(text)) && !bullet.test(line) && (rest.length > 0 || !/[.]$/.test(text))
      || !bullet.test(line) && (bullet.test(next) || bullet.test(previous)) && /^\S/.test(line) && !/[.]$/.test(text)
      || !bullet.test(line) && /^[^.:–—|]{2,40}(?::|\s[–—|-])\s+\S/.test(text) && /^\p{Lu}/u.test(text);
    if (starts && isName) projects.push({ name: clean(name), description: (rest.join(" ").replace(/\)$/, "").trim() || next.trim().replace(bullet, "")).slice(0, 300) });
    previous = text;
  });
}
