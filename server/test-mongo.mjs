import { MongoClient } from 'mongodb'
const uri =
  process.env.MONGODB_URI ||
  'mongodb+srv://adarshnamdeo304_db_user:Vsq8vzUJdtJp9VQn@growviasamples1apbz.egr9ta0.mongodb.net'
console.log('Testing:', uri.slice(0, 30) + '...')
const c = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 })
try {
  await c.connect()
  const dbs = await c.db('admin').command({ ping: 1 })
  console.log('PING OK:', JSON.stringify(dbs))
  const list = await c.db().admin().listDatabases()
  console.log('Databases:', list.databases.map(d => d.name).join(', '))
} catch (e) {
  console.error('FAILED:', e.message)
  if (e.cause) console.error('CAUSE:', e.cause.message)
} finally {
  await c.close()
}
