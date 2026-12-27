// Dynamic broadcast commentary engine + optional Web Speech API voice callout

export type CommentaryEvent =
  | 'kickoff'
  | 'goal'
  | 'finesse'
  | 'throughBall'
  | 'woodwork'
  | 'save'
  | 'slideSave'
  | 'tackle'
  | 'foul'
  | 'yellow'
  | 'red'
  | 'offside'
  | 'corner'
  | 'throwIn'
  | 'penalty'
  | 'injury'
  | 'physio'
  | 'weatherRain'
  | 'weatherClear'
  | 'halftime'
  | 'extratime'
  | 'fulltime'
  | 'tactic';

const BANK: Record<CommentaryEvent, string[]> = {
  kickoff: [
    'And we are underway under the floodlights!',
    'Whistle blows — kick-off and the crowd rises!',
    'Match begins! Early tempo will set the tone.',
  ],
  goal: [
    'GOAL! What a clinical finish into the corner!',
    'IT’S IN THE NET! The stadium erupts in pure ecstasy!',
    'SUBLIME! Picked out the postage stamp — unstoppable!',
    'GOAL! Ice-cold composure under immense pressure!',
  ],
  finesse: [
    'Oh, what a curler! Bending gloriously toward the far post!',
    'Pure technique — whipped finesse strike looking for the top corner!',
    'Gorgeous bend off the inside of the boot!',
  ],
  throughBall: [
    'Oh, what a killer through-ball splitting the backline wide open!',
    'Thread-the-needle pass right into stride!',
    'Sliced between the center-backs — they are in behind!',
  ],
  woodwork: [
    'CLANG! Off the frame of the goal — inches away from glory!',
    'The woodwork rattles! Keeper was completely beaten!',
    'Agonizingly off the post! The stadium lets out a huge gasp!',
  ],
  save: [
    'Brilliant reflexes from the goalkeeper to deny them!',
    'Strong hands! What a vital stop between the posts!',
    'Parried away! Commanding goalkeeping!',
  ],
  slideSave: [
    'WHAT A SLIDING SAVE! Sprawling low across the turf to smother it!',
    'Desperate outstretched sliding stop by the keeper — incredible courage!',
    'Flung himself horizontally along the goal line — miraculous save!',
  ],
  tackle: [
    'Crunch! Crisp timing wins possession cleanly.',
    'Superb recovery challenge to snuff out the danger.',
    'Strong, fair tackle — the crowd loves that commitment!',
  ],
  foul: [
    'Whistle goes — a clumsy challenge stops the break.',
    'Free kick awarded after a late tackle in midfield.',
  ],
  yellow: [
    'Referee reaches into the pocket — yellow card shown!',
    'Booked! That reckless challenge leaves them walking a tightrope.',
  ],
  red: [
    'RED CARD! Sent off — they are down to ten men!',
    'Straight off! Dramatic turning point in this contest!',
  ],
  offside: [
    'Flag goes up! Timed the run just a fraction too early.',
    'Caught marginally offside — the defensive line held its nerve.',
  ],
  corner: [
    'Turned behind for a corner kick! Big players marching into the box.',
    'Corner awarded — prime chance to whip one into the mixer.',
  ],
  throwIn: [
    'Ball sails over the touchline — throw-in coming up.',
  ],
  penalty: [
    'PENALTY! Referee points firmly to the spot — huge moment!',
    'Spot kick awarded! Twelve yards between hero and villain!',
  ],
  injury: [
    'Oh no — player stays down clutching their leg after that heavy knock!',
    'Play halted! Looks like a painful impact — waving for the physio.',
  ],
  physio: [
    'The medical team races onto the pitch with the physio kit.',
    'Brief treatment on the turf — hoping they can shake it off and continue.',
  ],
  weatherRain: [
    'Heavy clouds roll in — rain begins pouring down, slicking the pitch!',
    'A sudden downpour sweeps across the stadium! Ball will zip off the grass now.',
  ],
  weatherClear: [
    'The storm breaks and the stadium sky clears beautifully!',
    'Rain eases off — ideal crisp conditions for the closing stages!',
  ],
  halftime: [
    'Half-time whistle! Both managers head down the tunnel for team talks.',
  ],
  extratime: [
    'Level after 90! We are heading into 30 tense minutes of Extra Time!',
  ],
  fulltime: [
    'Full-time whistle! What a dramatic spectacle from start to finish!',
  ],
  tactic: [
    'Touchline shout! Tactical adjustment signaled from the technical area.',
  ],
};

export function pickCommentary(event: CommentaryEvent, subject?: string): string {
  const options = BANK[event];
  const base = options[Math.floor(Math.random() * options.length)];
  if (!subject) return base;
  if (event === 'goal') return `${subject} — ${base}`;
  if (event === 'finesse' || event === 'throughBall' || event === 'injury' || event === 'yellow' || event === 'red') {
    return `${subject}: ${base}`;
  }
  return base;
}

let lastSpokenAt = 0;

export function speakCommentary(text: string, enabled: boolean, muted: boolean): void {
  if (!enabled || muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const now = performance.now();
  // Throttle speech so rapid events never stack or annoy
  if (now - lastSpokenAt < 2600) return;
  lastSpokenAt = now;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[^\w\s.,!'’-]/g, ''));
    utter.rate = 1.08;
    utter.pitch = 1.0;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore browser speech synthesis restrictions
  }
}

export function stopCommentarySpeech(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}
