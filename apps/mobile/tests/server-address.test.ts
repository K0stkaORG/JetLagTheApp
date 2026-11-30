import assert from "node:assert/strict";
import { test } from "node:test";
import { serverAddress, verifyServer } from "../src/server";

test("invalid addresses prompt with a bare hostname", () => {
	assert.throws(() => serverAddress("not a hostname"), {
		message: "Enter a server address such as jetlag.example.com.",
	});
});

test("bare hostnames default to HTTPS", () => {
	assert.equal(serverAddress("jetlag.example.com"), "https://jetlag.example.com");
});

test("server verification uses the entered protocol and deployment subpath", async (t) => {
	const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ isJetlagServer: true }));
	for (const scheme of ["http", "https"]) {
		await verifyServer(serverAddress(`${scheme}://jetlag.example.com/games/`));
		assert.equal(fetch.mock.calls.at(-1)?.arguments[0], `${scheme}://jetlag.example.com/games/api/isJetlagServer`);
	}
});
