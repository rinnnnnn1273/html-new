import fs from 'node:fs';
const u=new URL(process.argv[2]);
if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(u.origin)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Expected your HTTPS workers.dev address');
const source=fs.readFileSync('brave.svg','utf8');
fs.mkdirSync('publish',{recursive:true});
fs.writeFileSync('publish/brave.svg',source.replace("const service='';","const service='"+u.origin+"';").replace('Connect search in Settings','Web and image results'));
console.log('Upload publish/brave.svg only. Never upload your API key.');
