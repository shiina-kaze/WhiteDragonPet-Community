"""Read one utterance from stdin. Never put text in arguments, diagnostics or a log."""
import asyncio
import sys
import edge_tts

async def speak():
    voice = edge_tts.Communicate(sys.stdin.buffer.read().decode(), sys.argv[1],
                                 connect_timeout=4, receive_timeout=5)
    async with asyncio.timeout(8):
        async for chunk in voice.stream():
            if chunk["type"] == "audio":
                sys.stdout.buffer.write(chunk["data"])

if __name__ == "__main__":
    asyncio.run(speak())
