(async () => {
  try {
    const response = await fetch(
      "./data/position-matchups.json?t="
      + Date.now(),
      {
        cache: "no-store"
      }
    );

    if (!response.ok) {
      throw new Error(
        "position-matchups.json HTTP "
        + response.status
      );
    }

    const data =
      await response.json();

    const defense =
      data.schema === 'position-defense-v2' && data.season === 'E2026' && data.seasonsUsed?.length === 1 && data.seasonsUsed[0] === 'E2026' ? data.defense || {} : {};
    window.__positionDefense = defense;


    window.__positionMatchupsPatched=true;
  }catch{window.__positionMatchupsPatched=true;}
})();