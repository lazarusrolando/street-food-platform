const languages=new Set(["en","ta","hi","te","ml","kn","bn","mr","gu"]);
export const previewBase="https://appassets.androidplatform.net/";

export function googleShopPreview(point,language){
    const {latitude,longitude}=point??{};
    if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)return null;
    const coordinates=latitude.toFixed(5)+","+longitude.toFixed(5);
    const lang=languages.has(language)?language:"en";
    return "https://www.google.com/maps?q="+encodeURIComponent(coordinates)+"&z=16&output=embed&hl="+lang;
}
export function previewDocument(point,language){
    const source=googleShopPreview(point,language);
    if(!source)return null;
    const escaped=source.replaceAll("&","&amp;");
    return '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{padding:0;margin:0;border:0;width:100%;height:100%;display:block;overflow:hidden;background:#eee9e1}</style><iframe title="Google Maps" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin" src="'+escaped+'"></iframe>';
}
export function allowShopMapNavigation(url){
    if(url===previewBase||url==="about:blank")return true;
    try{
        const target=new URL(url);
        return target.origin==="https://www.google.com"&&!target.username&&!target.password&&
            (target.pathname==="/maps"||target.pathname==="/maps/embed");
    }catch{return false;}
}
