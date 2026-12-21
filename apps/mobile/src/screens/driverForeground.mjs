export function createDriverForegroundGate() {
    let ticket = null;
    let pending = null;
    return {
        begin(){if(pending)return null;pending={};ticket=pending;return pending;},
        stop(){ticket=null;},
        isCurrent(value){return ticket!==null&&ticket===value;},
        end(value){if(pending!==value)return false;pending=null;return true;},
    };
}
export function canShareDriverPosition({appState,timestamp,now,lastSent}) {
    return appState==="active"&&Number.isFinite(timestamp)&&now-timestamp>=-5000&&
        now-timestamp<=30000&&now-lastSent>=4000;
}