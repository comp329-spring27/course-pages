'use strict';
const $ = (selector, context = document) => context.querySelector(selector);
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const course = window.COURSE;
const dateLabel = date => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
const withTag = text => escapeHTML(text).replace(/\s+(CONCEPT|BUILD|STRETCH)$/, (_, tag) => ` <span class="tag tag-${tag.toLowerCase().replace(' ', '-')}">${tag}</span>`);
const bullets = items => `<ul>${items.map(item => `<li>${withTag(item)}</li>`).join('')}</ul>`;
// A "a; b; c" list from the syllabus reads better as bullets: split it, capitalize each item.
const listItems = text => text.replace(/\.\s*$/, '').split(/;\s+|\.\s+(?=[A-Z][a-z]+:\s)/).map(item => item.replace(/^and\s+/, '')).map(item => item.charAt(0).toUpperCase() + item.slice(1));
const asList = (text, cls = '') => {
  const items = listItems(text);
  return items.length < 2 ? `<p${cls ? ` class="${cls}"` : ''}>${escapeHTML(text)}</p>` : `<ul${cls ? ` class="${cls}"` : ''}>${items.map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul>`;
};

// Schedule: one row per week; lecture details expand in place.
const eventLabel = event => {
  let label = event.replace(/\s*\((?!Weeks )[^)]*\)/, '');
  const day = event.match(/\(((?:Mon|Tue|Wed|Thu|Fri)(?:, [A-Z][a-z]{2} \d+)?)/);
  if (day) label += ` (${day[1]})`;
  const due = /\bdue\b|checkpoint|^exam [12]\b(?! review)/i.test(event) && !/^nothing/i.test(event);
  return `<span class="event${due ? ' due' : ''}">${escapeHTML(label)}</span>`;
};
// Lectures with a slide deck link it; the PDFs are listed in data.js.
const slidesLink = (week, lecture) => {
  const path = (course.slides[week] || {})[lecture];
  return path ? ` <a class="slides-link" href="${escapeHTML(path)}" target="_blank" rel="noopener" aria-label="Lecture ${lecture} slides (PDF)">[slides]</a>` : '';
};
const dividers = {
  'Week 0': ['shared', 'Getting ready', 'Before Jan 11'],
  'Week 1': ['data', 'Large-scale data processing', 'Weeks 1–4 · Christopher Jermaine'],
  'Week 5': ['training', 'Distributed and parallel computing', 'Weeks 5–8 · Yuke Wang'],
  'Week 9': ['training', 'Distributed computing for tensors and ML', 'Weeks 9–11 · Yuke Wang'],
  'Week 12': ['training', 'GPU hardware', 'Weeks 12–14 · Yuke Wang'],
  'Finals': ['shared', 'Finals', 'Apr 28–May 4']
};
$('#schedule-rows').innerHTML = course.schedule.map(week => {
  const divider = dividers[week.week] ? `<div class="block-divider block-${dividers[week.week][0]}"><span>${dividers[week.week][1]}</span><small>${dividers[week.week][2]}</small></div>` : '';
  // Expanded rows show only each lecture's topics (its CONCEPT line); the BUILD and STRETCH lines
  // stay in the syllabus.
  const topics = notes => notes.filter(note => /\sCONCEPT$/.test(note)).map(note => note.replace(/\s+CONCEPT$/, ''));
  const [title1, ...rest1] = week.lecture1;
  const [title2, ...rest2] = week.lecture2;
  const notes1 = topics(rest1), notes2 = topics(rest2);
  const summary = `<span class="week-col"><strong>${escapeHTML(week.week)}</strong><span class="week-dates">${escapeHTML(week.dates)}</span>${week.note.map(note => `<span class="week-note">${escapeHTML(note)}</span>`).join('')}</span>` +
    `<span class="lectures"><span>${escapeHTML(title1)}${slidesLink(week.week, 1)}</span>${title2 ? `<span>${escapeHTML(title2)}${slidesLink(week.week, 2)}</span>` : ''}</span>` +
    `<span class="events">${week.events.map(eventLabel).join('')}</span>`;
  if (!notes1.length && !notes2.length) return `${divider}<div class="week block-${week.block}">${summary}<span></span></div>`;
  const body = [[1, notes1], [2, notes2]].filter(([, notes]) => notes.length).map(([n, notes]) => `<div><h4>Lecture ${n}</h4>${notes.map(note => asList(note, 'topics')).join('')}</div>`).join('');
  return `${divider}<details class="week block-${week.block}"><summary>${summary}<span class="chevron" aria-hidden="true"></span></summary><div class="week-body">${body}</div></details>`;
}).join('');

// Assignments: a one-line summary each; scope and handout expand in place.
const summaries = {
  D1: 'Stream Wikipedia into Parquet and find the throughput bottleneck.',
  D2: 'Analyze the corpus with Spark and study how it scales.',
  D3: 'Deduplicate, tokenize, and shard the training dataset.',
  T1: 'Write a Triton kernel and compare framework execution modes.',
  T2: 'Build and benchmark CPU and GPU collectives.',
  T3: 'Train with synchronized gradients and analyze parallel layouts.'
};
const assignmentSlides = code => course.assignment_slides[code]
  ? ` <a class="slides-link" href="${escapeHTML(course.assignment_slides[code])}" target="_blank" rel="noopener" aria-label="${escapeHTML(code)} slides (PDF)">[slides]</a>` : '';
$('#assignment-list').innerHTML = course.assignments.map(a => `<details class="assignment ${a.thread}" id="assignment-${a.code}">
  <summary><span class="code">${a.code}</span><span class="assignment-main"><strong>${escapeHTML(a.title)}</strong><span>${summaries[a.code]}</span></span><span class="due">Due <time datetime="${a.date}">${dateLabel(a.date)}</time></span><span class="chevron" aria-hidden="true"></span></summary>
  <div class="assignment-body"><h4>What you build</h4>${asList(a.build)}<h4>Scaling study</h4>${asList(a.study)}<p class="assignment-foot"><a href="${escapeHTML(course.handouts[a.code])}" target="_blank" rel="noopener noreferrer">Handout on GitHub <span aria-hidden="true">↗</span></a>${assignmentSlides(a.code)}</p></div>
</details>`).join('');

// Course map: hovering, focusing, or tapping a stage card reveals why the stage exists (Why:) and what we will do in it (We will:), in the panel below the map.
const stageWhy = {
  D1: 'A model learns only from text you can legally use and read quickly, and a raw dump is one huge compressed file.',
  D2: 'A raw corpus is too large and messy to clean on one machine, so the work is split across many.',
  D3: 'Duplicates and leaked test data distort training, and the GPU needs fixed-format tokens it can read fast.',
  T1: 'A training step is millions of multiply-adds; a GPU runs them in parallel, and a framework turns model code into GPU work.',
  T2: 'One GPU is too slow and too small for large models, so many GPUs must exchange data at every step.',
  T3: 'Splitting training across GPUs only pays off if the split keeps memory and communication in check.'
};
const stageNotes = {
  D1: 'Stream a raw Wikipedia dump into Parquet records, then measure how throughput changes with more workers and find the bottleneck.',
  D2: 'Normalize the corpus and compute statistics with Spark DataFrames and SQL, then study strong and weak scaling and the effect of partition count.',
  D3: 'Remove near-duplicates with MinHash and LSH, train a BPE tokenizer, and write sharded training data that passes the dataset contract.',
  T1: 'Write a Triton reduction or fused elementwise kernel, validate it against PyTorch, use it in the forward pass of a supplied workload on your D3 data, and compare eager, kernel, and compiled execution.',
  T2: 'Build an all-reduce from point-to-point messages, benchmark NCCL collectives across GPUs with a guided two-server run, and fit a latency–bandwidth model.',
  T3: 'Implement data-parallel gradient averaging, work through tensor and pipeline layouts, and justify a 3D layout under a fixed GPU and memory budget.'
};
const overview = $('.overview');
const detailBody = $('#stage-detail-body');
const stages = [...document.querySelectorAll('.stage')];
let pinned = null;
const showDetail = stage => {
  const code = stage.dataset.code;
  const assignment = course.assignments.find(a => a.code === code);
  detailBody.className = `stage-detail-body detail-${assignment.thread}`;
  detailBody.innerHTML = `<strong>${code} · ${escapeHTML(stage.querySelector('span').textContent)}</strong><p class="stage-why"><b>Why:</b> ${escapeHTML(stageWhy[code])}</p><p class="stage-will"><b>We will:</b> ${escapeHTML(stageNotes[code])}</p><small>Due ${dateLabel(assignment.date)} · <a href="#assignment-${code}">Assignment details ↓</a></small>`;
  stages.forEach(item => item.classList.toggle('is-active', item === stage));
  overview.classList.add('is-showing');
};
const clearDetail = () => {
  if (pinned) return;
  stages.forEach(item => item.classList.remove('is-active'));
  overview.classList.remove('is-showing');
};
const openAssignment = code => {
  const row = $(`#assignment-${code}`);
  row.open = true;
  row.scrollIntoView({behavior: 'smooth', block: 'start'});
  row.querySelector('summary').focus({preventScroll: true});
};
let pointerType = 'mouse';
stages.forEach(stage => {
  stage.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch' && !pinned) showDetail(stage); });
  stage.addEventListener('focus', () => { if (!pinned) showDetail(stage); });
  stage.addEventListener('pointerdown', event => { pointerType = event.pointerType; });
  stage.addEventListener('click', () => {
    if (pointerType === 'touch') {
      pinned = pinned === stage ? null : stage;
      if (pinned) showDetail(stage); else clearDetail();
    } else {
      openAssignment(stage.dataset.code);
    }
  });
  stage.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openAssignment(stage.dataset.code); }
    if (event.key === 'Escape') { pinned = null; stage.blur(); clearDetail(); }
  });
});
overview.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') clearDetail(); });
overview.addEventListener('focusout', event => { if (!overview.contains(event.relatedTarget)) clearDetail(); });
detailBody.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link) { event.preventDefault(); pinned = null; openAssignment(link.hash.replace('#assignment-', '')); }
});
document.addEventListener('click', event => { if (pinned && !overview.contains(event.target)) { pinned = null; clearDetail(); } });

// Grading: pick a grade component or policy on the left; its explanation shows on the right.
const grading = $('.grading');
const gradeLinks = [...grading.querySelectorAll('.grade-link')];
const policyPanels = [...grading.querySelectorAll('.policy-panel')];
grading.classList.add('js-grading');
const showPolicy = (id, scroll) => {
  policyPanels.forEach(panel => { panel.hidden = panel.id !== id; });
  gradeLinks.forEach(link => link.setAttribute('aria-pressed', String(link.dataset.policy === id)));
  if (scroll && window.matchMedia('(max-width: 900px)').matches) $('.policy-detail').scrollIntoView({behavior: 'smooth', block: 'start'});
};
gradeLinks.forEach(link => {
  link.addEventListener('click', () => showPolicy(link.dataset.policy, true));
  link.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') showPolicy(link.dataset.policy, false); });
});
showPolicy(gradeLinks[0].dataset.policy, false);
