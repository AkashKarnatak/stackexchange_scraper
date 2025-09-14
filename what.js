import fetch from 'node-fetch'
import sqlite3 from 'sqlite3'
import { open } from 'sqlite'
import he from 'he'
import fs from 'node:fs/promises'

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

const [msgs, _] = await getMessages(roomId, maxMsgCount, 57744375)
await fs.writeFile('data.json', JSON.stringify(msgs))
