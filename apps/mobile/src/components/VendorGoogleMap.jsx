import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { WebView } from "react-native-webview";
import { colors, radius } from "../theme";
import { useLanguage } from "../i18n";
import { Button } from "./UI";
import { GoogleMapStatus, useGoogleMap } from "./GoogleMapTheme";
import { allowShopMapNavigation, previewBase, previewDocument } from "./googleShopPreview.mjs";

const delta = 0.008;

export function GoogleShopPreview({ point, onRetry, readOnly = false }) {
    const language = useLanguage(state => state.language);
    const t = useLanguage(state => state.t);
    const [failed,setFailed]=useState(false);
    const source=useMemo(()=>({html:previewDocument(point,language),baseUrl:previewBase}),[point.latitude,point.longitude,language]);
    if (!source.html || failed) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 12 }}>
        <Text style={{color:colors.ink,textAlign:"center"}}>{t("error_loading")}</Text>
        <Button title={t("retry")} onPress={onRetry} secondary />
    </View>;
    return <View style={{flex:1}} pointerEvents={readOnly?"none":"auto"}><WebView accessibilityLabel={t("map_google")} source={source} style={{flex:1,backgroundColor:colors.canvasDeep}}
        originWhitelist={["*"]} onShouldStartLoadWithRequest={request=>allowShopMapNavigation(request.url)}
        allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never" thirdPartyCookiesEnabled={false} geolocationEnabled={false} javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={false} startInLoadingState
        renderLoading={()=> <View style={{position:"absolute",inset:0,justifyContent:"center",alignItems:"center",backgroundColor:colors.canvasDeep}}>
            <ActivityIndicator accessibilityLabel={t("map_loading")} color={colors.primary}/>
        </View>}
        onError={()=>setFailed(true)}
        onHttpError={({nativeEvent:{url}})=>{if(allowShopMapNavigation(url))setFailed(true);}} /></View>;
}

export default function VendorGoogleMap({ point, name }) {
    const google = useRef(null);
    const map = useGoogleMap();
    const { latitude, longitude } = point;

    useEffect(() => {
        if (map.status === "loaded") google.current?.animateCamera({ center: { latitude, longitude } }, { duration: 350 });
    }, [latitude, longitude, map.status]);

    return <View style={{ height: 220, width: "100%", borderRadius: radius.md, overflow: "hidden",
        borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvasDeep }}>
        {map.status==="slow"?<GoogleShopPreview key={latitude+":"+longitude} point={point} onRetry={map.retry}/>:<>
            <MapView key={map.attempt} ref={google} {...map.mapProps} style={{ flex: 1 }}
                initialRegion={{ latitude, longitude, latitudeDelta: delta, longitudeDelta: delta }}
                scrollEnabled={false} zoomControlEnabled={false}>
                <Marker coordinate={{ latitude, longitude }} title={name} pinColor={colors.primary} />
            </MapView>
            <GoogleMapStatus map={map} />
        </>}
    </View>;
}
