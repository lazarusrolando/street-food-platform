const paint=(featureType,elementType,color)=>({featureType,elementType,stylers:[{color}]});
const themes={
    light:{base:"#f6eee2",road:"#fffaf2",edge:"#d9c8b2",highway:"#f6d49b",park:"#dce9d9",water:"#c8e1de",label:"#493a31",halo:"#fff9ef"},
    dark:{base:"#26221f",road:"#4b3c32",edge:"#624e42",highway:"#815b3b",park:"#263b31",water:"#203f4b",label:"#eee0ce",halo:"#201b17"},
};
export function googleRoadStyles(theme){
    const s=theme==="dark"?themes.dark:themes.light;
    return [
        paint("all","geometry",s.base),paint("all","labels.text.fill",s.label),paint("all","labels.text.stroke",s.halo),
        paint("administrative","geometry.stroke",s.edge),paint("road","geometry.fill",s.road),
        paint("road","geometry.stroke",s.edge),paint("road.highway","geometry.fill",s.highway),
        paint("poi.park","geometry.fill",s.park),paint("water","geometry.fill",s.water),
        {featureType:"poi.business",elementType:"labels",stylers:[{visibility:"off"}]},
    ];
}
export function watchGoogleRoadTheme(map,root=globalThis.document?.documentElement,Observer=globalThis.MutationObserver){
    let previous;
    const update=()=>{
        const theme=root?.dataset?.theme==="dark"?"dark":"light";
        if(theme===previous)return;
        previous=theme;
        map.setOptions?.({styles:googleRoadStyles(theme)});
    };
    update();
    if(!root||!Observer)return ()=>{};
    const observer=new Observer(update);
    observer.observe(root,{attributes:true,attributeFilter:["data-theme"]});
    return ()=>observer.disconnect();
}
