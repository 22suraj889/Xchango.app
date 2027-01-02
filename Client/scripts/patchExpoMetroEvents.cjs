const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const cliBasePath = path.join(
  'build',
  'src',
  'start',
  'server',
  'metro',
);
const cliCandidates = [
  path.join(clientRoot, 'node_modules', '@expo', 'cli'),
  path.join(
    clientRoot,
    'node_modules',
    'expo',
    'node_modules',
    '@expo',
    'cli',
  ),
];
const cliRoot = cliCandidates.find((candidate) => fs.existsSync(candidate));

if (!cliRoot) {
  throw new Error('Could not find the installed Expo CLI Metro watcher module.');
}

const listenerMarker = 'const listener = ({ eventsQueue })=>{';
const patchedListener = 'const listener = (changeEvent)=>{\n        const eventsQueue = getEventsQueue(changeEvent);';
const helper = `
function getEventsQueue(changeEvent) {
    if (Array.isArray(changeEvent.eventsQueue)) {
        return changeEvent.eventsQueue;
    }
    const changes = changeEvent.changes;
    if (!changes) {
        return [];
    }
    const eventsQueue = [];
    const addDirectories = (directories, type)=>{
        for (const filePath of directories || []){
            eventsQueue.push({ type, filePath, metadata: { type: 'd' } });
        }
    };
    const addFiles = (files, type)=>{
        for (const [filePath, metadata] of files || []){
            eventsQueue.push({ type, filePath, metadata: { ...metadata, type: 'f' } });
        }
    };
    addDirectories(changes.addedDirectories, 'add');
    addFiles(changes.addedFiles, 'add');
    addFiles(changes.modifiedFiles, 'change');
    addFiles(changes.removedFiles, 'delete');
    addDirectories(changes.removedDirectories, 'delete');
    return eventsQueue;
}`;

function patchWatcherModule(fileName, debugMarker, expectedListenerCount) {
  const filePath = path.join(cliRoot, cliBasePath, fileName);
  const source = fs.readFileSync(filePath, 'utf8');
  const hasHelper = source.includes('function getEventsQueue(changeEvent)');
  const listenerCount = source.split(listenerMarker).length - 1;

  if (hasHelper) {
    const patchedListenerCount = source.split(patchedListener).length - 1;
    if (patchedListenerCount !== expectedListenerCount) {
      throw new Error(
        `Expected ${expectedListenerCount} patched listeners in ${fileName}, found ${patchedListenerCount}.`,
      );
    }
    return;
  }

  if (listenerCount !== expectedListenerCount) {
    throw new Error(
      `Expected ${expectedListenerCount} Expo CLI Metro listeners in ${fileName}, found ${listenerCount}.`,
    );
  }
  if (!source.includes(debugMarker)) {
    throw new Error(`Could not find the expected patch point in ${fileName}.`);
  }

  const patchedSource = source
    .replace(debugMarker, `${debugMarker}\n${helper}`)
    .replaceAll(listenerMarker, patchedListener);
  fs.writeFileSync(filePath, patchedSource);
}

patchWatcherModule(
  'waitForMetroToObserveTypeScriptFile.js',
  "const debug = require('debug')('expo:start:server:metro:waitForTypescript');",
  3,
);
patchWatcherModule(
  'metroWatchTypeScriptFiles.js',
  "const debug = require('debug')('expo:start:server:metro:metroWatchTypeScriptFiles');",
  1,
);
