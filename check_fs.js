const FS = require('expo-file-system');
console.log('Exported Keys:', Object.keys(FS));
console.log('cacheDirectory:', FS.cacheDirectory);
console.log('documentDirectory:', FS.documentDirectory);
