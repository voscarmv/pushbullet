import WebSocket from "ws";
import fetch from "node-fetch";
import { exec } from "child_process";
import 'dotenv/config';

const ACCESS_TOKEN = process.env.PB_TOKEN;
const STREAM_URL = `wss://stream.pushbullet.com/websocket/${ACCESS_TOKEN}`;
const PUSH_API_URL = "https://api.pushbullet.com/v2/pushes";

let lastModified = 0; // timestamp of the most recent push we’ve seen

const ws = new WebSocket(STREAM_URL);

ws.on("open", () => {
  console.log("Connected to Pushbullet stream");
});

ws.on("message", async (data) => {
  const msg = JSON.parse(data.toString());

  if (msg.type === "nop") return; // heartbeat, ignore

  if (msg.type === "tickle" && msg.subtype === "push") {
    console.log("🔔 Push change detected. Checking for updates...");

    try {
      // Use the last known timestamp to only fetch new pushes
      const url =
        lastModified > 0
          ? `${PUSH_API_URL}?modified_after=${lastModified}`
          : `${PUSH_API_URL}?active=true&limit=3`;

      const res = await fetch(url, {
        headers: { "Access-Token": ACCESS_TOKEN },
      });
      const json = await res.json();
      const pushes = json.pushes || [];

      if (pushes.length === 0) {
        console.log("No new pushes.");
        return;
      }

      for (const push of pushes) {
        // Update timestamp
        if (push.modified > lastModified) {
          lastModified = push.modified;
        }

        // Handle note pushes (from IFTTT or mobile)
        if (push.type === "note") {
          console.log(`📝 New note: "${push.title}" — ${push.body}`);

          // Example condition: trigger script if title matches
          if (push.title === "Run Script") {
            console.log("▶ Running local script...");
            exec("bash ~/scripts/myscript.sh", (err, stdout, stderr) => {
              if (err) {
                console.error("Script error:", err);
              } else {
                console.log("Script output:", stdout);
              }
            });
          }
        }
      }
    } catch (err) {
      console.error("Error fetching new pushes:", err);
    }
  }
});

ws.on("close", () => console.log("Pushbullet stream closed"));
ws.on("error", (err) => console.error("WebSocket error:", err));
