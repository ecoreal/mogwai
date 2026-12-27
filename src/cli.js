import { brainPath, initBrain, loadBrain, saveBrain, commit, growthRings, git } from './brain.js';
import { writeEpisodic, sweepDecay, forget, remember, listEpisodic, HIBERNATE_AT } from './memory.js';
import { classify, drift, moodOf, reaction, bondLevel } from './personality.js';
import { summarizeTapeFile } from './tape.js';
import { writeDiary, readDiary } from './diary.js';
import { statsLines } from './render.js';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { createRequire } from 'node:module';
const VERSION = createRequire(import.meta.url)('../package.json').version;
const QUIET = process.env.MOGWAI_QUIET === '1'; // cron mode: facts, no flavor
const HELP = `🐾 mogwai ${VERSION} — a pet with a git repo for a brain

usage:
  mogwai init [--name Momo] [--path DIR]     create the brain (a git repo)
  mogwai feed "shipped v0.1 today"           it remembers, and grows a little
  mogwai feed --tape session.jsonl           it eats your coding sessions (agent JSONL)
  mogwai chat "the redis thing"            it remembers aloud (LLM voice optional)
  mogwai remember "coffee goes in cups"      a fact for the semantic shelf
  mogwai forget <word>                       deliberate forgetting (git mv — reversible)
  mogwai diary [--tail N | --all]            write today's page / read (no bond)
  mogwai watch                               the pet, alive (full-screen; q quits)
  mogwai adopt <git-url> [--path DIR]        adopt a shared brain (bond resets)
  mogwai breed <other> --name Kid --path DIR  two brains, one egg (traits mixed,
                                             memories inherited with provenance)
  mogwai family [--depth N]                  who this pet came from, and from whom
  mogwai pet [--oneline]                     just the pet (PS1='$(mogwai pet --oneline) \\$ ')
  mogwai export [--out FILE]                 the brain as a shareable HTML scrapbook
  mogwai stats                               the pet, its traits, its growth rings
  mogwai dream                              faded memories distill into facts
  mogwai vet                                 brain checkup: git, drift, fading memories
  mogwai sync [--remote URL] [--pull]        push/pull the brain — it's just git

the brain lives at --path, $MOGWAI_HOME, or ~/.local/share/mogwai
memories decay like Ebbinghaus curves; below weight ${HIBERNATE_AT} they hibernate to memory/cold/
nothing is ever really lost: cd <brain> && git log / git revert`;

const energyRecovery = brain => {
  const hours = (Date.now() - Date.parse(brain.state.lastEvent)) / 36e5;
  return Math.min(100, brain.state.energy + hours * 6);
};

export async function main(argv) {
  const [cmd, ...rest] = argv;
  const flags = { _: [] };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--path') flags.path = rest[++i];
    else if (a === '--name') flags.name = rest[++i];
    else if (a === '--remote') flags.remote = rest[++i];
    else if (a === '--json') flags.json = true;
    else if (a === '--tail') flags.tail = rest[++i];
    else if (a === '--all') flags.all = true;
    else if (a === '--out') flags.out = rest[++i];
    else if (a === '--tape') flags.tape = rest[++i];
    else if (a === '--oneline') flags.oneline = true;
    else if (a === '--from') flags.from = rest[++i];
    else if (a === '--inherit') flags.inherit = Number(rest[++i]);
    else if (a === '--depth') flags.depth = Number(rest[++i]);
    else if (a === '-h' || a === '--help') flags.help = true;
    else if (a === '-v' || a === '--version') flags.version = true;
    else flags._.push(a);
  }
  let text = flags._.join(" ");
  const path = brainPath(flags.path);
  if (flags.version || cmd === '-v' || cmd === '--version') { console.log(VERSION); process.exitCode = 0; return; }
  if (!cmd || flags.help || cmd === '-h' || cmd === '--help' || cmd === 'help') { console.log(HELP); process.exitCode = cmd ? 0 : 1; return; }

  if (cmd === 'init') {
    const name = flags.name || 'Momo';
    const { existed } = initBrain(path, name);
    console.log(existed
      ? `🐾 ${name} already lives at ${path}`
      : `🐣 ${name} took first breath at ${path}\n   try: mogwai feed "hello world" --path ${path}`);
    return;
  }

  if (cmd === 'adopt') {
    const url = flags._[0];
    if (!url) { console.error('adopt what? — mogwai adopt <git-url> [--path DIR]'); process.exitCode = 1; return; }
    if (existsSync(join(path, 'state.json'))) { console.error(`a brain already lives at ${path} — pass --path to choose another home`); process.exitCode = 1; return; }
    console.log(`🐕 adopting from ${url} …`);
    const { spawnSync } = await import('node:child_process');
    // synced brains always live on main (sync does branch -M main); bare
    // repos' HEAD often points elsewhere, so check out main explicitly
    let r = spawnSync('git', ['clone', '--quiet', '--branch', 'main', url, path], { encoding: 'utf8' });
    if (r.status !== 0) r = spawnSync('git', ['clone', '--quiet', url, path], { encoding: 'utf8' });
    if (r.status !== 0) {
      rmSync(path, { recursive: true, force: true }); // don't leave husks
      console.error('clone failed: ' + (r.stderr || '').trim());
      process.exitCode = 1;
      return;
    }
    const adopted = loadBrain(path);
    if (!adopted) { console.error('not a mogwai brain (no state.json) — refusing'); process.exitCode = 1; return; }
    adopted.state.bond = 0; // bonds are earned, not inherited
    saveBrain(adopted);
    commit(path, '🤝 adopted (bond reset — trust is rebuilt)');
    console.log(`🤝 ${adopted.state.name} moved in at ${path}`);
    console.log(`   ${growthRings(path)} memories' worth of history · bond reset to 0 — say hi: mogwai feed "hello"`);
    return;
  }


  if (cmd === 'breed') {
    const [other] = flags._;
    if (!other) { console.error('breed with whom? — mogwai breed <other-brain|git-url> --name Kid --path DIR'); process.exitCode = 1; return; }
    const kidName = flags.name || 'Kid';
    const childPath = flags.path;
    if (!childPath) { console.error('breeding needs a new home for the egg — add --path DIR (never overwrites a life)'); process.exitCode = 1; return; }
    const { loadParent, breed } = await import('./breed.js');
    let mother;
    try { mother = loadParent(flags.from || brainPath(null)); }
    catch (e) { console.error(`breed: this brain — ${e.message}`); process.exitCode = 1; return; }
    let father;
    try { father = loadParent(other); }
    catch (e) { console.error(`breed: ${e.message}`); process.exitCode = 1; return; }
    if (mother.state.name === father.state.name && mother.path === father.path) {
      console.error('breed: a pet cannot breed with itself — pick another brain'); process.exitCode = 1; return;
    }
    try {
      const r = breed({ parentA: mother, parentB: father, childPath, name: kidName, inherit: Number.isFinite(flags.inherit) ? flags.inherit : undefined });
      if (QUIET) {
        console.log(`${r.brain.path} ${r.inherited} ${r.facts}`);
      } else {
        console.log(`🐣 ${kidName} hatched at ${r.brain.path}`);
        console.log(`   ${mother.state.name} × ${father.state.name} · ${r.inherited} inherited memor${r.inherited === 1 ? 'y' : 'ies'} · ${r.facts} fact${r.facts === 1 ? '' : 's'}`);
        console.log('   ' + Object.entries(r.brain.traits).map(([k, v]) => `${k} ${Math.round(v * 100)}`).join(' · '));
        console.log(`   meet the family: mogwai family --path ${r.brain.path}`);
      }
    } catch (e) {
      console.error(`breed: ${e.message}`);
      process.exitCode = 1;
    } finally {
      if (father.temporary) { try { (await import('node:fs')).rmSync(father.path, { recursive: true, force: true }); } catch {} }
    }
    return;
  }

  const brain = loadBrain(path);
  if (!brain) {
    console.error(`no brain at ${path} — run: mogwai init --path ${path}`);
    process.exitCode = 1;
    return;
  }

  // every visit: rest up, then let old memories fade
  brain.state.energy = Math.round(energyRecovery(brain));
  const hibernated = sweepDecay(brain);

  if (cmd === 'feed') {
    if (flags.tape) {
      // the pet eats your coding sessions: one session → one summary memory
      let s;
      try { s = summarizeTapeFile(flags.tape); }
      catch (e) {
        console.error(`feed --tape: cannot read ${flags.tape} (${e.code === 'ENOENT' ? 'no such file' : e.message})`);
        process.exitCode = 1;
        return;
      }
      const counts = `${s.steps} step${s.steps === 1 ? '' : 's'} · ${s.tools} tool${s.tools === 1 ? '' : 's'} · ${s.errors} error${s.errors === 1 ? '' : 's'}`;
      writeEpisodic(brain, `coded with tape: ${s.headline} (${counts})`, { importance: s.importance, tags: s.tags });
      brain.traits = drift(brain.traits, s.headline);
      brain.state.feeds += 1;
      brain.state.energy = Math.max(0, brain.state.energy - 8);
      brain.state.bond = Math.min(100, brain.state.bond + 2);
      brain.state.lastEvent = new Date().toISOString();
      const mood = moodOf(brain.state, brain.traits, s.importance);
      brain.state.mood = mood;
      saveBrain(brain);
      commit(path, `🌱 lived through a coding session: ${s.headline.slice(0, 40)}`);
      if (QUIET) console.log(`stored · importance ${s.importance} · energy ${brain.state.energy} · bond ${brain.state.bond}`);
      else console.log(`🐾 ${reaction(mood)}\n   📼 ${counts}`);
      return;
    }
    if (text === '-') {
      // pipe mode: echo "shipped x" | mogwai feed -
      try { text = readFileSync(0, 'utf8').trim(); } catch { text = ''; }
      if (!text) { console.error('feed -: stdin was empty'); process.exitCode = 1; return; }
    }
    if (!text) { console.error('feed what? — mogwai feed "shipped v0.1"'); process.exitCode = 1; return; }
    const { importance, tags } = classify(text);
    writeEpisodic(brain, text, { importance, tags });
    brain.traits = drift(brain.traits, text);
    brain.state.feeds += 1;
    brain.state.energy = Math.max(0, brain.state.energy - 8);
    brain.state.bond = Math.min(100, brain.state.bond + 2);
    brain.state.lastEvent = new Date().toISOString();
    const mood = moodOf(brain.state, brain.traits, importance);
    brain.state.mood = mood;
    saveBrain(brain);
    commit(path, `🌱 grew from: ${text.slice(0, 40)}`);
    if (QUIET) console.log(`stored · importance ${importance} · energy ${brain.state.energy} · bond ${brain.state.bond}`);
    else {
      console.log(`🐾 ${reaction(mood)}`);
      if (hibernated.length) console.log(`   ( ${hibernated.length} old memor${hibernated.length === 1 ? 'y fades' : 'ies fade'} to cold storage )`);
    }
    return;
  }

  if (cmd === 'remember') {
    if (!text) { console.error('remember what?'); process.exitCode = 1; return; }
    remember(brain, text);
    brain.state.lastEvent = new Date().toISOString();
    saveBrain(brain);
    commit(path, `📎 learned: ${text.slice(0, 40)}`);
    console.log('📎 filed under "things that are true".');
    return;
  }

  if (cmd === 'forget') {
    if (!text) { console.error('forget what?'); process.exitCode = 1; return; }
    const moved = forget(brain, text);
    if (!moved.length) { console.log('nothing matched — it never knew that.'); return; }
    saveBrain(brain);
    commit(path, `🌫 forgot: ${text.slice(0, 40)} (recoverable)`);
    for (const t of moved) console.log(`🌫 forgotten: ${t}`);
    console.log('   (recoverable: git checkout inside the brain — forgetting is just a move)');
    return;
  }

  if (cmd === 'diary') {
    const tail = Number(flags.tail) || 0;
    if (tail > 0 || flags.all) { // read mode: no write, no bond
      console.log(readDiary(brain, flags.all ? 0 : tail));
      return;
    }
    const page = await writeDiary(brain, hibernated);
    saveBrain(brain);
    console.log(page);
    console.log(`\n📖 appended to DIARY.md · bond ${brain.state.bond}/100 (${bondLevel(brain.state.bond)})`);
    return;
  }

  if (cmd === 'stats') {
    brain.state.mood = moodOf(brain.state, brain.traits);
    const coldDir = join(path, 'memory', 'cold');
    const counts = {
      episodic: listEpisodic(brain).length,
      cold: existsSync(coldDir) ? readdirSync(coldDir).filter(f => f.endsWith('.md')).length : 0,
      facts: (readFileLines(join(path, 'memory', 'semantic.md')) || []).filter(l => l.startsWith('- ')).length,
    };
    saveBrain(brain);
    const override = Number(process.env.MOGWAI_BIRTH_OVERRIDE); // days, for demos/tests
    console.log(statsLines(brain, counts, growthRings(path), Number.isFinite(override) ? override : undefined).join('\n'));
    return;
  }

  if (cmd === 'recall') {
    const list = listEpisodic(brain);
    if (!list.length) { console.log('(nothing on the warm shelf — feed it something)'); return; }
    for (const m of list.slice(0, 20)) console.log(`  [${'▓'.repeat(Math.round(m.importance * 5)).padEnd(5, '░')}] ${m.body.split('\n')[0].slice(0, 60)}`);
    return;
  }

  if (cmd === 'sync') {
    const remote = flags.remote || null;
    if (remote) {
      const has = git(path, 'remote').out.trim().split('\n').includes('origin');
      const r = has
        ? git(path, 'remote', 'set-url', 'origin', remote)
        : git(path, 'remote', 'add', 'origin', remote);
      if (!r.ok) { console.error('could not set remote:', r.out.trim()); process.exitCode = 1; return; }
      console.log(`🔗 remote origin → ${remote}`);
    }
    const origin = git(path, 'remote', 'get-url', 'origin');
    if (!origin.ok) {
      console.log(`no remote yet. give it one:\n  mogwai sync --remote git@github.com:you/mogwai-brain.git`);
      process.exitCode = 1;
      return;
    }
    git(path, 'branch', '-M', 'main');
    const pull = flags._.includes('--pull');
    if (pull) {
      const p = git(path, 'pull', '--rebase', 'origin', 'main');
      if (!p.ok) { console.error('pull failed:\n' + p.out.trim()); process.exitCode = 1; return; }
      console.log('📥 pulled — new memories in.');
    }
    const push = git(path, 'push', '-u', 'origin', 'main');
    if (!push.ok) {
      if (/does not appear|not a git repository/i.test(push.out)) {
        console.error(`remote is not a repository. create it first:\n  git init --bare <url>\nthen: mogwai sync --path ${path}`);
      } else {
        console.error('push rejected — the remote brain has commits you lack.\nrun: mogwai sync --pull --path ' + path);
      }
      process.exitCode = 1;
      return;
    }
    console.log(`🧠 pushed ${growthRings(path)} memories' worth of commits to ${origin.out.trim()}`);
    return;
  }

  if (cmd === 'family') {
    const { lineageOf, renderLineage } = await import('./breed.js');
    const tree = lineageOf(brain, Number.isFinite(flags.depth) ? flags.depth : 4);
    if (!tree.parents.length) {
      console.log(QUIET ? 'founder' : `🧬 ${brain.state.name} is a founder — no parents.\n   make a family: mogwai breed <other-brain> --name Kid --path DIR`);
      return;
    }
    console.log(renderLineage(tree));
    return;
  }

  if (cmd === 'pet') {
    // shell-integration view: PS1='$(mogwai pet --oneline) \$ '
    const { stageOf, ageDaysOf } = await import('./growth.js');
    const override = Number(process.env.MOGWAI_BIRTH_OVERRIDE);
    const days = Number.isFinite(override) ? override : ageDaysOf(brain.state.birth);
    const stage = stageOf(days, brain.state.bond ?? 0);
    const mood = brain.state.mood || 'curious';
    const eyes = mood === 'sleepy' ? '-.-' : mood === 'smug' ? '¬.¬' : mood === 'in-the-zone' ? '-.-' : 'o.o';
    if (flags.oneline) console.log(`( ${eyes} ) ${brain.state.name} · ${stage} · ${mood}`);
    console.log(`   /\\_/\\\n  ( ${eyes} )\n   > ^ <   ← ${brain.state.name}, ${stage}, feeling ${mood}`);
    return;
  }

  if (cmd === 'export') {
    const { exportBrain } = await import('./export.js');
    const out = flags.out || `mogwai-${brain.state.name.toLowerCase()}.html`;
    const r = exportBrain(brain, out);
    console.log(QUIET ? `${r.path} ${r.bytes}` : `📕 ${brain.state.name}'s scrapbook → ${r.path} (${(r.bytes / 1024).toFixed(1)} KB)`);
    return;
  }

  if (cmd === 'watch') {
    const { watch } = await import('./watch.js');
    await watch(brain);
    return;
  }

  if (cmd === 'chat') {
    if (!text) { console.error('chat about what? — mogwai chat "the redis thing"'); process.exitCode = 1; return; }
    const { chat } = await import('./chat.js');
    const { converse } = await import('./llm.js');
    const r = await chat(brain, text, converse);
    if (QUIET) { r.memories.forEach(m => console.log(`- ${m.body.split('\n')[0]}`)); if (r.mode === 'llm') console.log(r.reply); }
    else {
      console.log(r.mode === 'llm' ? r.reply : `🐾 ${r.reply}`);
      if (r.memories.length && r.mode === 'llm') console.log(`\n(based on ${r.memories.length} warm memor${r.memories.length === 1 ? 'y' : 'ies'})`);
    }
    return;
  }

  if (cmd === 'dream') {
    const { dream } = await import('./dream.js');
    const { distill } = await import('./llm.js');
    const r = await dream(brain, distill);
    if (!r.dreamed) console.log(QUIET ? 'nothing to dream' : '😴 nothing to dream — no faded memories yet');
    else console.log(QUIET ? `distilled ${r.dreamed} memories` : `💭 dreamed: ${r.dreamed} faded memories became "${r.fact}"`);
    return;
  }

  if (cmd === 'vet') {
    const { vet } = await import('./vet.js');
    if (!existsSync(path)) { console.error(`no brain at ${path}`); process.exitCode = 1; return; }
    const { lines, problems } = vet(path);
    if (flags.json) console.log(JSON.stringify({ ok: problems === 0, problems: problems.length ? lines.filter(l => l.startsWith('✗')) : [], info: lines }));
    else {
      console.log(lines.join('\n'));
      console.log(problems ? `\n🩺 ${problems} issue(s) need attention` : '\n🩺 all good — a healthy brain');
    }
    if (problems) process.exitCode = 1;
    return;
  }

  console.log(HELP);
  process.exitCode = 1;
}

function readFileLines(file) {
  try { return readFileSync(file, 'utf8').split('\n'); } catch { return null; }
}
