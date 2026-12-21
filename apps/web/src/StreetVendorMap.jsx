import {useLanguage} from "./i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { isMapPoint, mapFrame } from "./mapFrame";

const HEIGHT = 230;

export default function StreetVendorMap({ point, vendorName }) {
  const {t} = useLanguage();
    const container = useRef(null);
    const [width, setWidth] = useState(0);
    const latitude = point?.latitude;
    const longitude = point?.longitude;
    const frame = useMemo(() => mapFrame([{ latitude, longitude }], width, HEIGHT, 16), [latitude, longitude, width]);

    useEffect(() => {
        const element = container.current;
        const measure = () => setWidth(element.clientWidth);
        const observer = new ResizeObserver(measure);
        measure();
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return <div ref={container} style={{height: HEIGHT, position: "relative", overflow: "hidden", borderRadius: 10,
        background: "repeating-linear-gradient(45deg, #eaf0e6 0 9px, #e5ebe0 9px 18px)"}}>
        <div role="img" aria-label={t("location") + ": " + vendorName}>
            {frame?.tiles.map(tile => <img key={tile.key} src={tile.url} alt="" width={256} height={256} draggable={false}
                onError={event => { event.currentTarget.style.visibility = "hidden"; }}
                onLoad={event => { event.currentTarget.style.visibility = "visible"; }}
                style={{position:"absolute", left:tile.left, top:tile.top, maxWidth:"none"}}/>)}
            {frame && isMapPoint(point) && <div title={vendorName} style={{position:"absolute", left:"50%", top:"50%", transform:"translate(-50%, -50%)",
                width:20, height:20, borderRadius:"50%", border:"3px solid white", background:"#086c46", boxShadow:"0 1px 7px #444"}}/>}
        </div>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer"
            style={{position:"absolute",right:3,bottom:2,padding:"1px 4px",background:"#fff",fontSize:10}}>© OpenStreetMap contributors</a>
    </div>;
}
