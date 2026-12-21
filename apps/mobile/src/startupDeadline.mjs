/** A deadline for startup only. Late results cannot reopen a finished step. */
export async function startupDeadline(action, milliseconds) {
    const controller = new AbortController();
    let timer;
    try {
        return await Promise.race([
            Promise.resolve().then(() => action(controller.signal)),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    controller.abort();
                    reject(new Error("Startup step timed out"));
                }, milliseconds);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}
