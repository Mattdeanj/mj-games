// The original inputs still own keyboard selection, map restrictions and
// carousel navigation. If an image fails, leave the generated preview in place.
(() => {
  const lobby = document.getElementById('lobby-screen');
  const section = document.getElementById('map-choice-section');
  if (!lobby || !section) return;

  // A new local setup starts on the first map. Never replace a saved choice.
  if (!localStorage.getItem(LOBBY_SETTINGS_STORAGE_KEY) && !currentGameState) {
    gameSetupSettings = normalizeGameSetupSettings({...gameSetupSettings,boardLayoutMode:'open_ocean'});
    syncLobbySettingsForm();
  }

  function covers(path, name, frames) {
    const sheet = new Image();
    sheet.onload = () => {
      const list = lobby.querySelector('input[name="'+name+'"]')?.closest('.pm-carousel');
      if (!list) return;
      list.style.setProperty('--cover-sheet','url("'+sheet.src+'")');
      for (const input of list.querySelectorAll('input[name="'+name+'"]')) {
        const index = frames.indexOf(input.value);
        const card = input.closest('.pm-mode-card');
        if (!card || index < 0) continue;
        card.style.setProperty('--frame-x',(index%3)*50+'%');
        card.style.setProperty('--frame-y',Math.floor(index/3)*50+'%');
        card.classList.add('fleet-cover');
      }
      if (name !== 'board-layout-mode') return;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'fleet-layout-toggle';
      toggle.textContent = 'Show layouts';
      toggle.addEventListener('click',()=>{
        const live = list.classList.toggle('fleet-layouts');
        toggle.textContent = live ? 'Show artwork' : 'Show layouts';
      });
      section.querySelector('.settings-choice-divider').append(toggle);
    };
    sheet.src = withBasePath(path);
  }
  covers('/client/assets/cic/missions.webp','objective-mode',[
    'carrier_elimination','domination','capture_flag',
    'king_of_hill','smear_engineer','pirate_killer',
    'zombie','gauntlet','harbor_town',
  ]);
  covers('/client/assets/cic/waters.webp','board-layout-mode',[
    'open_ocean','arctic','random','three_isles','world_map','strait','custom',
  ]);
})();
