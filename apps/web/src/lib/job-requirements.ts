/**
 * Read which skills a job post demands, which it would only like, and which it rules out.
 * No inference: every name returned is written in the post.
 */

export type Need = "required" | "preferred" | "unwanted";
type Section = Need | "other";

const headings: [RegExp, Section][] = [
  [/^(?:what you (?:won['’]?t|will not|do(?:n['’]?t| not)) need|(?:do not|don['’]t) worry about|not (?:needed|required|necessary)|you (?:won['’]t|will not) need|what we (?:don['’]t|do not) (?:need|want)|you (?:do not|don['’]t) need|(?:what is |what['’]s )?(?:not part of|outside) (?:the|this) (?:job|role)|out of scope|please skip|(?:what )?you can leave (?:at home|behind)|not a (?:match|fit)|(?:a word on )?what (?:this|it) (?:isn['’]t|is not)|no need)\b/i, "unwanted"],
  [/^(?:(?:preferred|desired|desirable|optional|additional|extra|bonus|other)(?:[, ]+(?:but )?not (?:essential|required|mandatory))?(?: (?:skills?|qualifications?|experience|requirements?|points?|criteria|knowledge)(?: (?:and|&) (?:skills?|experience|qualifications?|knowledge))?)?|(?:nice|good|great)[ -]to[ -]haves?|brownie points|(?:a |big |huge )?(?:plus(?:es)?|bonus(?: points)?)(?: (?:if|for)\b.*)?|added advantages?|(?:an )?advantages?|assets?|(?:what )?(?:would|will) (?:set you apart|be (?:a )?(?:plus|bonus|great|nice))\b.*|it (?:would|will|['’]d) be (?:great|nice|good|lovely|a (?:plus|bonus))\b.*|(?:we['’]d|we would) (?:also )?love\b.*|(?:extra|bonus) credit|not essential\b.*|even better\b.*|(?:it|what) (?:helps|would help)\b.*|(?:it |that )?(?:would|will|['’]d) be (?:cool|awesome|great|nice)\b.*|(?:extra|bonus) points\b.*|what (?:would|will|['’]d) (?:make us (?:smile|(?:even )?happ(?:y|ier))|impress us)\b.*|(?:lovely|nice|welcome|useful|handy) extras?|extras?|what is optional|(?:skills?|qualifications?|experience|knowledge|requirements?) (?:preferred|desired|desirable)|desired|preferred|desirables?|you(?:['’]ll| will)? (?:get|earn) (?:extra|bonus) points\b.*)$/i, "preferred"],
  [/^(?:(?:(?:minimum|required|essential|mandatory|basic|key|core|technical|must[- ]have|primary|job|role|candidate|professional|your|the|our|person)\s+)*(?:skills?|qualifications?|requirements?|must[- ]haves?|criteria|competenc(?:y|ies)|experience|expertise|credentials|specifications?|tech(?:nology|nical)? stack)(?:\s*(?:and|&|\/)\s*(?:skills?|qualifications?|requirements?|experience|competenc(?:y|ies)|education))?(?:\s+(?:required|needed|(?:you(?:['’]ll| will)? )?(?:need|bring|have)|we(?:['’]re| are) (?:looking for|after)))?|what (?:we(?:['’]re| are)? (?:need|look(?:ing)? for|expect|require)|you(?:['’]ll| will)? (?:need|bring|have|should (?:have|bring|know)))(?: to (?:have|succeed|bring))?|who you are|who we(?:['’]re| are) looking for|about you|you (?:have|bring|are|should have|must have|will have|will need|(?:must|should) know|(?:must|should) be)|(?:the )?candidates? (?:should|must|will|needs? to)(?: have| be| know)?|what we ask(?: (?:for|of you))?|(?:the |our )?ideal candidate(?: (?:has|is|will have))?|your (?:background|profile|experience|skills|toolkit)|minimum experience|to (?:be successful|succeed|do this well|apply)\b.*you.*|must[- ]haves?|we need|we expect|requirements?|the must[- ]haves?|(?:required|mandatory|essentials?|minimum)(?: (?:skills?|experience|qualifications?)(?: (?:and|&) (?:skills?|experience|qualifications?))?)?|what (?:must|should|do) you (?:know|have|need|bring)|what we (?:need|expect|want|ask)(?: (?:from|of) you)?|you(?:['’]ll| will|['’]re| are) (?:a (?:good )?(?:fit|match)|fit in)(?: if)?|this (?:is|role is|job is) for you if|(?:desired |ideal |required )?candidate (?:profile|requirements?)|person(?:al)? specification|your (?:skills?|profile)(?: (?:and|&) \w+)?|skills?(?: (?:and|&) (?:experience|qualifications?|knowledge|tools))?|tools(?: (?:and|&) \w+)?|technolog(?:y|ies))$/i, "required"],
  [/^(?:about\b.*|(?:our |the )?(?:benefits|perks|offer|culture|story|company|team|tech|product|unit|mission|values)\b.*|(?:what |why )?(?:we offer|you (?:get|gain|receive)|you['’]ll (?:get|gain|receive)|join us|us)|what['’]s in it for you|compensation\b.*|salary\b.*|pay\b.*|ctc|package|how (?:to apply|we (?:hire|work))|to apply|apply\b.*|(?:our )?(?:hiring|interview|selection|application|recruitment) (?:process|steps|timeline)|what happens next|next steps|equal opportunity\b.*|(?:please )?note\b.*|logistics|location|schedule|working hours|contact|who we are|(?:key |main |your |job |core |primary )?(?:responsibilities|duties|accountabilities|tasks)(?: and (?:responsibilities|duties))?|what you(?:['’]ll| will|['’]d| would) (?:do|be doing|work on|own|be working on)|(?:the|your) (?:role|position|job|work|shift|day|week|mission|impact|tasks)|job (?:description|summary|overview|purpose)|role (?:overview|summary|purpose)|day[- ]to[- ]day|a (?:typical )?day\b.*|what (?:the|your) .{3,30} looks like|you(?:['’]ll| will) spend your days|overview|summary|description|package|rewards?|the (?:deal|process|package|details)|practical details|(?:additional|other|further|general) information|good to know|who can apply|(?:physical|travel|legal|visa) requirements|(?:essential|key|main|core) (?:duties|functions|tasks)|perks|remarks|scope of work|(?:roles?|position|job) (?:(?:and|&) responsibilities|profile|details)|main duties\b.*|(?:what|where|when|how) (?:will|do|does|is|are|much)\b.*|(?:on|in) this (?:role|internship|job|position),? you(?:['’]ll| will)|you(?:['’]ll| will)|what you(?:['’]ll| will) (?:own|learn|achieve)|how a .{3,30} looks|(?:other|some) things\b.*|regards|thanks\b.*)$/i, "other"],
];

const negated = /\b(?:not (?:be )?(?:needed|required|necessary|expected|essential to)|no(?:t)? (?:need|have to|required)|(?:do(?:es)?|did|will|are|is|would) not (?:need|use|have to|expect|expected|want|touch|write|require|be (?:asked|expected))|(?:don|doesn|didn|won|aren|isn|wouldn)['’]t (?:need|use|have to|expected|expect|want|be (?:asked|expected|part of|touching|using)|worry|require|touch|write)|no (?:[\w-]+ ){0,3}(?:experience|knowledge|training|background|skills?) (?:with|in|of|is|are|needed|required)|without (?:any )?(?:experience|knowledge)|never (?:need|be asked|have to)|retired|(?:different|separate|another|other) (?:team|group|squad|department)|their (?:world|side|job)|team (?:writes|uses|handles|looks after|owns|runs)|handles? (?:that|this|it|the)\b|even though|rather than|instead of|switched off|please do not|need not|no longer|not (?:be )?considered|not looking for|rejected|moved away|(?:is|are)(?:n['’]t| not| therefore not) (?:part|relevant|doing|looking)|(?:stay|stays) (?:off|at home|out)|forget about|looks after|(?:maintained|written|built|run|owned) .{0,30}by (?:a|an|the|our|another)|go near)\b/i;
// What the company runs or who sits where, said without asking for it.
const theirs = /^(?:our|the|we) (?:\w+ ){0,3}(?:product|platform|app|apps|website|site|stack|system|front ?end|back ?end|service|software|tool|company|group|team|office|client|store|portal|[\w-]+ team) (?:is|are|was|runs?|uses?|sits?|lives?|works?|handles?)\b|\b(?:is|are) (?:built|written|made|developed) (?:in|on|with)\b/i;
const logistic = /\b(?:office|based|join (?:us|our)|our team|remote|hybrid|on[- ]site|relocat\w+|location|salary|days? (?:a|per) week|interview|apply|send|call|founded|headquarter\w*|clients? (?:include|such))\b/i;
// "Our jobs run on Ray, and we want someone who has used it": the demand points back.
const pointsBack = /\b(?:both|these|those|them|either|it|there|this before|the newer tools)\b/i;
// "You keep Salesforce tidy" describes the person they want. "You join a team of six" does not.
const portrait = /^(?:and )?you (?:also |already )?(?:keep|plan|run|write|speak|read|build|design|test|manage|understand|think|love|like|enjoy|track|measure|code|script|automate|debug|model|analy[sz]e|qualify|sell|teach|treat|hold)\b/i;
const money = /[₹$€£]\s?\d|\b(?:ctc|lpa|lakhs?|stipend|salary|p\.a\.|per (?:month|annum|year|hour|day)|k-\d+k)\b/i;
const languages = /^(?:(?:fluent|native|good|basic|clear|written|spoken|business) )*(?:english|german|french|spanish|dutch|polish|portuguese|italian|hindi|arabic|kannada|tamil|telugu|marathi|bengali|gujarati|punjabi|malayalam|urdu|mandarin|chinese|cantonese|japanese|korean|thai|vietnamese|bahasa(?: indonesia)?|russian|turkish|swedish|danish|norwegian|finnish|greek|hebrew|hausa|swahili)\b(?: .*level)?$/i;
const optional = /\b(?:nice|good|great|lovely|helpful|useful) (?:to have|if|but)|\b(?:bonus|a plus|big plus|real plus|plus point|preferred|preferably|desirable|desired|optional|advantage(?:ous)?|beneficial|ideally|lovely|welcome|not essential|would be (?:a |an )?(?:real |big |great |nice )?(?:plus|bonus|asset|advantage|great|nice|helpful)|(?:is|are) an? (?:plus|asset|bonus)|happen to know|if you(?:['’]ve| have| know| also)|some exposure|(?:brownie|extra|bonus) points|be cool|(?:isn['’]t|not) a (?:condition|deal[- ]?breaker|must)|neither is expected|happy to see|delighted to|we['’]?(?:d| would) (?:also )?love|happily teach|can teach|(?:that|which|it)['’]?(?:d| would) (?:also )?be (?:brilliant|great|lovely|useful|a bonus)|would be (?:useful|brilliant|lovely|handy)|(?:is|are) (?:also )?(?:useful|handy|welcome)|(?:we['’]?(?:d| would)|would) be pleased|helps? (?:when|if|you)|bring(?:s|ing)? extra)\b/i;
const demanded = /\b(?:must|required|requires?|mandatory|essential|is a (?:given|must)|are a must|non-negotiable|need(?:s|ed)? (?:someone|a person|people|you)|you(?:['’]ll| will)? (?:also |already |really |still )?(?:need|have (?!the|a chance|access|to (?:work|report))|know|bring|write|use|hold|also know)|you(?:['’]ve| have) (?:used|worked|built|shipped|trained|run|written|led|managed|deployed|been|done|got|carried|designed|spent|\d|at least|solid|strong|good|experience|hands)|you(?:['’]re| are) (?:confident|comfortable|fluent|good|strong|skilled|experienced|able|certified|fast|proficient)|you (?:are|should)\b|good (?:[\w-]+ ){0,3}(?:skills|knowledge|understanding|command|grasp)|(?:strong|solid|excellent|deep|advanced|proven|practical|sound|confident|fluent|proficien\w+|expertise|expert|hands[- ]on|skilled|certified|competent|experienced|comfortable)\b[^.;]{0,30}\b(?:in|with|of|using|on|at|skills?|knowledge|experience|command|grasp|understanding)|(?:working|good|solid|practical|sound) knowledge|(?:very )?particular about|experience (?:with|in|using|of|running|building|on)|(?:they|who|he or she|the candidate|candidates?|applicants?|someone) (?:has|have|should|must|write|know|is|are|need)\b|(?:is|are) expected|we (?:expect|need|want|require|ask for)\b|looking for (?:someone|a|an|people)|at least \d|\d+\+? ?(?:years?|yrs?)|minimum (?:of )?\d|fluency in|daily use of|knows?\b|good at|who['’]s\b|(?:who|and) has (?:built|run|used|put|led|worked)|got to know|compulsory|to do this well|have (?:also )?(?:built|used|worked|written|run|spent|led|shipped)|(?:is|are) second nature|in(?:side)? and out|we (?:will|do) expect|(?:is|are) what we (?:use|schedule|work|build))\b/i;

// Words that look like a name or a list item, but aren't a skill to practise.
const soft = /\b(?:something|anything|follow|communicat\w*|team ?work|team player|attention to|interpersonal|written|verbal|spoken|self[- ](?:starter|motivated)|motivat\w*|passion\w*|attitude|ability|willing\w*|curio\w*|problem[- ]solving|organi[sz]\w*|leadership|mentor\w*|empathy|visa|relocat\w*|resume|cv|references|etc|you|your|we|our|us|they|who|someone|people|everyone|mindset|personality|judg(?:e)?ment|time management|multitask\w*|deadlines?|street|road|page|openings?|licen[cs]e|car|passport|graduation|internship|security clearance)\b/i;
const degree = /\b(?:degree|bachelor\w*|master['’]?s|diploma|pgdm|institute|graduat\w*|ph\.?d|b\.?\s?(?:e\.|tech|sc|com)\b|m\.?\s?(?:tech|sc|com)\b|mba|enrol\w*|related field)/i;
const generic = /\b(?:detail|years?|yrs?|months?|weeks?|days?|experience|background|registration|licen[cs]e|travel|shift|weekend|salary|notice|portfolio|check|equivalent|similar|others?|candidates?|applicants?|customers?|clients?|colleagues?|stakeholders?|teams?|company|business(?:es)?|job|role|office|hybrid|remote|full[- ]time|things?|start[- ]?ups?|environment|industry|domain|coursework|projects?|program|class|course|one|two|three|four|five|six|both|brand|macros|college|university|school|not|production|international)\b/i;
const places = /^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|india|europe|germany|uk|usa?|eu|canada|australia|ireland|austria|gulf|bengaluru|bangalore|mumbai|pune|chennai|hyderabad|delhi|noida|gurugram|gurgaon|kolkata|berlin|london|toronto|new york|remote|hybrid|lpa|ctc|inr|usd|eur|gbp|cad|aud|rs|wfo|wfh|asap|am|pm|b2b|b2c|d2c|saas|kpis?|okrs?|ceo|cto|cfo|hr|we|you|the|our|this|if|a|an|and|or|any|some|knowledge|experience|good|strong|solid|working|valid|current|proven|previous|prior|basic|advanced|hands-on|minimum|please|note|must|also|at|in|on|for|with|using|yes|no|both|either|candidate|candidates|bachelor|bachelors|master|masters|english-speaking|office|support|note|plus|bonus|they|it|to|as|have|has|having|are|is|used|comfort|comfortable|confident|understanding|exposure|familiarity|proficiency|proficient|expertise|expert|fluent|fluency|ability|daily|several|two|three|one|four|five|first|second|third|what|that|there|here|when|where|who|how|why|be|been|being|will|would|should|can|could|may|not|do|does|did|know|knowing|write|own|build|built|run|ran|lead|led|set|get|make|take|give|help|work|works|worked|design|designed)$/i;

const months = /^(?:jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|tember|ober|ember)?$/i;
const lead = new RegExp(String.raw`^(?:(?:\d+\+?(?=\s)|(?:and|or|also|plus|with|in|of|on|using|including|especially|particularly|ideally|preferably|e\.g\.|such as|like|for example|any|some|a|an|the|our|very|really|know|knowing|knows|made|built|led|you(?:['’]ve| have)?|have|having|has|can|must|should|be|are|is|to|at least|minimum|strong|solid|good|excellent|deep|advanced|basic|proven|practical|sound|confident|fluent|valid|current|previous|prior|recent|hands[- ]on|working|daily|real|sharp|clear|decent|thorough|in[- ]depth|general|great|full|real|demonstrated|extensive|professional|commercial|relevant|first|second)\b|(?:experience|knowledge|exposure|understanding|proficien(?:t|cy)|certification|certified|skills?|skilled|familiar(?:ity)?|expertise|expert|background|command|comfort(?:able)?|grasp|use|used|using|running|building|writing|managing|designing|developing|deploying|integrating|handling|written|worked|played|tried|studying|towards|fluency|competen(?:t|ce)|ease|years?)\b(?:\s+(?:with|of|in|to|using|on|as per|around|at|from|for|by))?)\s*)+`, "i");

function sectionOf(line: string): { section: Section; rest: string } | null {
  // "Mandatory skills - Python, SQL" is a heading too.
  const dashed = /^(.{4,40}?)\s+[-–—]\s+(.+)$/.exec(line);
  if (dashed && !line.slice(0, dashed[1].length).includes(":") && headings.some(([pattern, kind]) => kind !== "other" && pattern.test(dashed[1].trim()))) {
    return { section: sectionOf(dashed[1])?.section ?? "other", rest: dashed[2] };
  }
  const [head, ...tail] = line.split(/:\s|:$/);
  const title = head.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, "");
  if (title.length > 64 || /[.!?]\s/.test(title)) return null;
  const rest = tail.join(": ").trim();
  const colon = line.includes(":");
  for (const [pattern, section] of headings) {
    // "Experience running Kafka" is a line of its own, not the heading "Experience".
    if (pattern.test(title)) return { section, rest };
  }
  // An unknown heading ends the section above it. Unmarked list items stay in it.
  if (!colon && /\p{L}{3}/u.test(title) && title === title.toUpperCase() && title.split(/\s+/).length >= 2 && title.length >= 10 && !/\d/.test(title)) return { section: "other", rest };
  return null;
}

/** Split a sentence where its verdict can change: "SQL is a must, Tableau would be a plus". */
function clauses(sentence: string): string[] {
  return sentence.split(/;\s*|,?\s+(?:but|although|though|while|whereas)\s+|,\s+(?:and|so)\s+(?=(?:you|they|we|if|any|it|hands|no)\b)|,\s+(?=(?:you|they|we|if you)\b)|\s+and\s+(?=(?:you(?:['’]ve| have| must| should| know| also)|any\b|if\b|treat\b|\w+ experience is))/i)
    .map(part => part.trim()).filter(Boolean);
}

type Item = { text: string; alternative: boolean; aside: boolean };

/** Break "Python, SQL and AWS or GCP" into items, marking those offered as alternatives. */
function items(clause: string): Item[] {
  const parts = clause.split(/(\s*,\s*(?:and\s+|or\s+)?|\s+and\/or\s+|\s+(?:and|or|plus|as well as|with|through|via)\s+|\s+[/|&+]\s+|\s+[–—-]{1,2}\s+|(?<=\s)\(|(?<!\(\w{1,3})\)|\s*•\s*)/i);
  const result: Item[] = [];
  let depth = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const text = parts[i].trim();
    const before = parts[i - 1] ?? "";
    const after = parts[i + 1] ?? "";
    if (before.includes("(")) depth++;
    if (before.includes(")")) depth--;
    // In "A, B or C" only B and C are sure to be a choice.
    const choice = /\bor\b|\s\/\s/i;
    if (text) result.push({ text, alternative: choice.test(before) || choice.test(after), aside: depth > 0 });
  }
  return result;
}

const listNoun = /^(?:casting|testing|pricing|marketing|forecasting|model+ing|accounting|budgeting|costing|machining|programming|scripting|wireframing|prototyping|welding|nursing|dosing|planning|sourcing|recruiting|copywriting|bookkeeping|editing|advertising|invoicing|scheduling|training|networking|engineering|tracking|reporting|mapping|auditing)$/i;
const tail = /\s+(?:at (?:a )?(?:\w+ )?level|certifications?|certificates?|certified|designation|credentials?|skills?|knowledge|experience|exposure|concepts?|standards?|for|to|in|on|from|as|at|backed|by|that|which|where|because|so|when|during|across|inside|under|beyond|rather|well)\b.*$/i;

function named(text: string, listed: boolean, start: boolean): string[] {
  let value = text.replace(/^["'“‘]|["'”’.]+$/g, "").trim();
  for (let previous = ""; previous !== value;) {
    previous = value;
    value = value.replace(lead, "").trim();
  }
  value = value.replace(tail, "").trim();
  if (!value || degree.test(text) || languages.test(value)) return [];
  if (/\b(?:requirements|duties|responsibilities|information|process|benefits|perks|details|conditions)$/i.test(value)) return [];
  const words = value.split(/\s+/);
  const written = /\p{Lu}\S*\p{Lu}|\p{Ll}\p{Lu}|\p{Lu}\S*\s+\p{Lu}/u.test(value);
  if (listed && words.length <= 4 && value.length >= 2 && value.length <= 45 && !soft.test(value) && !places.test(value)
      && !words.some(word => months.test(word))
      && (written || !generic.test(value)) && !/^\d/.test(value)
      && !/\b(?:is|are|was|be|will|would|that|which|this|these|those|it|its|every|each|into|than|as|by|per|of|a|an|the|them|keep|don['’]?t)\b/i.test(value)
      && (!/(?:ing|ed)$/i.test(words[0]) || listNoun.test(words[0]) || written)) return [value];
  // Otherwise only take words written as names: capitals, digits or symbols inside a word.
  const found: string[] = [];
  let run: string[] = [];
  const flush = () => {
    const name = run.join(" ").replace(/['’]s$/, "");
    if (name.length > 1 && !run.some(word => months.test(word)) && !places.test(name) && !soft.test(name) && !/^[\d.,+%-]+$/.test(name)) found.push(name);
    run = [];
  };
  const tokens = text.replace(/["“”()]/g, " ").trim().split(/\s+/);
  tokens.forEach((raw, index) => {
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, "");
    const shaped = /\p{Lu}.*\p{Lu}|\p{Ll}\p{Lu}|\p{L}\d|[+#]$|\p{L}[&.]\p{L}/u.test(word);
    const capital = /^\p{Lu}/u.test(word) && !places.test(word) && !languages.test(word)
      // The first word of a line is capital anyway, unless it stands alone or starts a name.
      && (index > 0 || (!start && (tokens.length === 1 || /^\p{Lu}/u.test(tokens[1] ?? ""))));
    if (word && (shaped || capital)) run.push(word);
    else if (run.length && /^\d+(?:\.\d+)?$/.test(word) && word.length <= 4) run.push(word);
    else flush();
    if (/[,;:]$/.test(raw)) flush();
  });
  flush();
  return found;
}

/** `mentioned` holds names from the duties, which the post never puts as a demand. */
export interface Requirements { required: string[]; preferred: string[]; unwanted: string[]; mentioned: string[] }

/** `detect` returns the known skills in a text. Names it doesn't know are kept as written. */
export function readRequirements(lines: string[], detect: (text: string) => string[], company = ""): Requirements {
  const needs: Record<Need | "mentioned", Map<string, string>> = { required: new Map(), preferred: new Map(), unwanted: new Map(), mentioned: new Map() };
  let section: Section = "other";
  const add = (need: Need | "mentioned", clause: string, listed: boolean) => {
    // A sentence isn't a list: "they write TypeScript with care" names one skill, not two.
    const pieces = clause.split(/,|\band\b/);
    const inline = need === "required" && pieces.length >= 3 && /^(?:you )?(?:must|should)\b|\b(?:required|mandatory|must)\b/i.test(clause)
      && pieces.slice(1, -1).every(piece => piece.trim().split(/\s+/).length <= 3);
    const list = inline || listed && !/\b(?:you|they|we|who|is|are|has|have|should|must|will|been|can)\b/i.test(clause);
    const known = need === "unwanted" || (!listed && logistic.test(clause)) || money.test(clause) || (clause.match(/\s\|\s/g)?.length ?? 0) > 1;
    const parts = items(clause).map((item, index) => {
      const skills = detect(item.text);
      const names = known ? [] : named(item.text, list && !item.aside, index === 0 && !listed && item.text.split(/\s+/).length > 1).filter(name => !detect(name).length);
      return { ...item, terms: [...skills, ...names.filter(name => !skills.some(k => k.toLowerCase().includes(name.toLowerCase())))] };
    });
    // Terms that the split cut in two, such as "test and learn" or "CI & CD".
    const whole = detect(clause).filter(name => !parts.some(part => part.terms.includes(name)));
    const choices = parts.filter(part => part.alternative && part.terms.length).length;
    for (const part of parts) {
      // "AWS or GCP" demands neither one by itself.
      if (need === "required" && part.alternative && choices > 1) continue;
      for (const term of part.terms) needs[need].set(term.toLowerCase(), term);
    }
    if (need !== "required" || choices < 2) for (const term of whole) needs[need].set(term.toLowerCase(), term);
  };
  for (const line of lines) {
    const heading = sectionOf(line);
    let body = line;
    if (heading) {
      section = heading.section;
      body = heading.rest;
      if (!body) continue;
    }
    for (const sentence of body.split(/(?<=[.!?])\s+/)) {
      const parts = clauses(sentence);
      const said = parts.map((part): Need | null =>
        negated.test(part) ? "unwanted" : optional.test(part) ? "preferred" : demanded.test(part) || portrait.test(part) ? "required" : null);
      const terms = (part: string) => detect(part).length || named(part, false, false).length;
      const back = parts.findLastIndex((part, index) => index > 0 && said[index] === "required" && pointsBack.test(part) && !terms(part));
      parts.forEach((part, index) => {
        let need: Need | null = said[index];
        if (section === "unwanted") need = "unwanted";
        else if (index < back && need !== "unwanted" && need !== "preferred" && !logistic.test(part)) need = "required";
        else if (section === "preferred") need = need === "unwanted" ? "unwanted" : "preferred";
        else if (section === "required") need ??= "required";
        else if (need === null && theirs.test(part)) need = "unwanted";
        // "If you know Python, that's a plus": the verdict stands in the next clause.
        else if (need === null && said[index + 1] && said[index + 1] !== "required") need = said[index + 1];
        else if (need === null && index > 0 && said[index - 1] === "required") need = "required";
        else if (need === null && section === "other" && theirs.test(sentence)) need = "unwanted";
        if (need) add(need, part, section === "required" || section === "preferred");
        else if (/\byou(?:['’]ll| will)\b|\bwe (?:also )?(?:use|work|write|run|keep|test|deploy|document|track|qualify)\b/i.test(part)) add("mentioned", part, false);
      });
    }
  }
  if (company) for (const map of Object.values(needs)) map.delete(company.toLowerCase());
  for (const key of needs.unwanted.keys()) needs.preferred.delete(key);
  for (const key of needs.required.keys()) { needs.preferred.delete(key); needs.unwanted.delete(key); }
  for (const need of ["required", "preferred"] as const) for (const key of needs[need].keys()) needs.mentioned.delete(key);
  return {
    mentioned: [...needs.mentioned.values()],
    required: [...needs.required.values()], preferred: [...needs.preferred.values()], unwanted: [...needs.unwanted.values()],
  };
}
