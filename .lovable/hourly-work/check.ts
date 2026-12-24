import { PGlite } from '@electric-sql/pglite';import {readFileSync} from 'node:fs';
const db=new PGlite();await db.exec(readFileSync('src/test/hourly/fixture.sql','utf8'));try{await db.exec(readFileSync('.lovable/hourly-work/workflow.sql','utf8'));console.log('SQL OK')}catch(e){console.error(e);process.exit(1)}await db.close();
