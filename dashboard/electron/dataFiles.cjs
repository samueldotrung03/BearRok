// Where the backend keeps its files when the desktop app runs it: this app's own folder on the
// computer. The backend's defaults sit beside its code, which in the packaged app is inside
// BearRok.app. An update would erase them there, and writing there breaks the app's signature.
const path = require('node:path');

/** Environment settings for the backend, given the app's data folder. */
function dataFiles(folder) {
  return {
    LOCAL_DATA_FILE: path.join(folder, 'store.json'),
    // Which of Claude, ChatGPT and Grok is connected on this computer.
    HARNESS_FILE: path.join(folder, 'harness.json'),
    OPPORTUNITIES_DB_DIR: path.join(folder, 'opportunities-db'),
    CAREER_GUIDES_FILE: path.join(folder, 'career-guides.json'),
  };
}

module.exports = { dataFiles };
