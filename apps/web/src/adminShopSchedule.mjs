export const scheduleDays = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
export const MAX_WEEKLY_STOPS = 40;

export function scheduleEntry({day, start, end, label}, coords) {
    const latitude=coords?.latitude, longitude=coords?.longitude;
    if (!Number.isInteger(day) || day < 0 || day > 6 ||
        !validWeeklyHours(start,end) || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude)>90 || Math.abs(longitude)>180) return null;
    const name=label.trim();
    if (Array.from(name).length>180) return null;
    return {day_of_week:day,start_time:start+":00",end_time:end+":00",latitude,longitude,
        label:name || null,valid_from:null,valid_until:null};
}

export function validWeeklyHours(start,end) {
    const time=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
    return time.test(start)&&time.test(end)&&start!==end;
}

export function writableSchedule(rows) {
    return rows.map(({day_of_week,start_time,end_time,latitude,longitude,label,valid_from,valid_until}) => (
        {day_of_week,start_time,end_time,latitude,longitude,label:label ?? null,
            valid_from:valid_from ?? null,valid_until:valid_until ?? null}
    ));
}

// Replacement regenerates IDs on the server. A stale selection must not delete a different stop.
export function removeWeeklyStop(rows,id) {
    return rows.some(row=>row.id===id) ? writableSchedule(rows.filter(row=>row.id!==id)) : null;
}
