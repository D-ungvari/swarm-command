/** What a player can do about the computer's openings (`aiPlans.ts`), by opening. Shown after the match, next to the build that was played. */
const ANSWERS: Readonly<Record<string, string>> = {
  '12-pool': 'Wall your ramp with a Barracks and two Supply Depots, raise them when Zerglings come, and keep SCVs ready to repair.',
  'baneling-bust': 'Banelings break Supply Depots and melt Marines in a clump. Put a Bunker or a Siege Tank behind the wall and spread out.',
  'ravager-timing': 'Bile outranges Bunkers. Step out of the marked ground, and have Marauders and Siege Tanks before the fifth minute.',
  'two-base': 'Roaches cannot shoot up. Marauders, Siege Tanks and a Banshee hold them; scout how many bases there are.',
  'three-hatch': 'Few units early on. Attack before the fifth minute, or take a third base yourself.',
  'reaper-expand': 'The Reaper hunts Drones. Two Queens and four Zerglings chase it off; then take your third base.',
  'three-rax': 'Marines and Marauders come early and in number. Spine Crawlers and Queens buy time for Roaches or Banelings.',
  'hellion-expand': 'Hellions burn Drones and Zerglings. Close the way in with Queens and Roaches, which they hardly scratch.',
  banshee: 'Banshees go for your Drones, and may cloak. Have Queens, and a Spore Crawler in every mineral line.',
  'command-first': 'Thin defence for minutes. Zerglings and Banelings punish it, but the ramp to the main may be walled: hit the natural base.',
};

/** The answer to a plan, as `opening/style`. */
export const answerTo = (plan: string): string => ANSWERS[plan.split('/')[0]] ?? '';
