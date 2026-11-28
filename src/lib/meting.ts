/** Doorlopende tevredenheidsmetingen: 'eerste maand' vanaf 4 weken tot 4 maanden in dienst, 'vertrek' zodra uit dienst is gemeld. */
export function metingVoor(e: { meting: string | null }, u: { inDienstSinds: string }, vertrekt: boolean) {
  if (e.meting === "onboarding") {
    const dagen = (Date.now() - new Date(`${u.inDienstSinds}T12:00:00`).getTime()) / 864e5;
    return dagen >= 28 && dagen <= 120;
  }
  if (e.meting === "exit") return vertrekt;
  return true;
}
