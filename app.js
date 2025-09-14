import fetch from 'node-fetch'
import sqlite3 from 'sqlite3'
import { open } from 'sqlite'
import he from 'he'

const roomId = process.env.ROOMID
const maxMsgCount = process.env.MAX_MSG_COUNT || 500

const randInt = (min, max) => {
  return Math.floor(Math.random() * (max - min) + min)
}

const sleep = async (x) => new Promise((res) => setTimeout((_) => res(), x))

async function initDB() {
  const db = await open({
    filename: './physics-chat-stackexchange.db',
    driver: sqlite3.Database,
  })
  await db.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      event_type INTEGER NOT NULL,
      time_stamp INTEGER NOT NULL,
      content TEXT NOT NULL,
      user_id INTEGER,
      user_name TEXT NOT NULL,
      room_id INTEGER NOT NULL,
      message_id INTEGER PRIMARY KEY,
      parent_id INTEGER,
      message_edits INTEGER,
      show_parent BOOLEAN
    );
  `)
  return db
}

const getMessages = async (roomId, n, before) => {
  const data = {
    mode: 'Messages',
    msgCount: n,
  }
  if (before) {
    data.before = before
  }
  const res = await fetch(
    `http://chat.stackexchange.com/chats/${roomId}/events`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    }
  )
  const json = await res.json()
  const msgs = json.events.filter((x) => x.content !== undefined)
  msgs.forEach((x) => {
    x.content = he.decode(x.content)
  })
  return [msgs, json.events.length !== n]
}

const db = await initDB()
let before = undefined

// compile insertion sql statement
const insertQuery = `
  INSERT INTO chats (
    event_type, time_stamp, content, user_id, user_name, 
    room_id, message_id, parent_id, message_edits, show_parent
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`
const stmt = await db.prepare(insertQuery)

// get all messages and save to DB
while (true) {
  const [msgs, done] = await getMessages(roomId, maxMsgCount, before)

  // save to db
  for (const msg of msgs) {
    await stmt.run(
      msg.event_type,
      msg.time_stamp,
      msg.content,
      msg.user_id,
      msg.user_name,
      msg.room_id,
      msg.message_id,
      msg.parent_id,
      msg.message_edits,
      msg.show_parent
    )
  }

  if (done) break

  before = msgs[0].message_id
  console.log(`Successfully saved msgs till ${before}`)
  await sleep(randInt(1, 10) * 1000) // sleep for anywhere between 1 to 10 secs
}

await stmt.finalize()
await db.close()

console.log('Wooho done 🎉🎉')
