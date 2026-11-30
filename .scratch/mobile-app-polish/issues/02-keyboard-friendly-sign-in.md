# 02: Keyboard-friendly sign-in

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players can enter a server address, log in, or create an account without the keyboard obscuring the focused field or interrupting the flow.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] On small Android and iOS screens, the focused field stays visible and Continue remains reachable while the keyboard is open, including with large text.
- [ ] The keyboard action verifies the server address. Next focuses the password field, and the password action submits login or account creation using the same validation and duplicate-submission protection as Continue.
- [ ] Guidance shows a bare hostname. Bare hostnames default to HTTPS, and explicit HTTP, HTTPS, and deployment subpaths still work through server verification.
