import dotenv from 'dotenv'; import {DatabaseSync} from 'node:sqlite'; import {Pool} from '@neondatabase/serverless';
dotenv.config({path:'.env.neon.local',quiet:true});
const url=process.env.HAULPILOT360_DATABASE_URL||process.env.DATABASE_URL||process.env.POSTGRES_URL;
if(!url) throw Error('Neon connection variable is missing');
const db=new DatabaseSync('data/haulpilot.db',{readOnly:true}), pool=new Pool({connectionString:url,max:1}); let c;
try {
 c=await pool.connect(); await c.query('BEGIN READ ONLY');
 const r=await c.query("SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position");
 const p=new Map(); for(const x of r.rows){if(!p.has(x.table_name))p.set(x.table_name,new Set());p.get(x.table_name).add(x.column_name);}
 const ts=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all(), missing=[];
 for(const t of ts){const q='"'+t.name.replace(/"/g,'""')+'"'; for(const x of db.prepare('PRAGMA table_info('+q+')').all()) if(!p.get(t.name)?.has(x.name)) missing.push({table:t.name,column:x.name,issue:'MISSING IN NEON'});}
 console.log('SQLite tables:',ts.length,'Neon columns:',r.rows.length); console.log('SQLite columns missing from Neon:'); console.table(missing); console.log('Missing count:',missing.length); await c.query('ROLLBACK');
} finally {if(c)c.release(); await pool.end(); db.close();}