import type {Metadata,Viewport} from "next";
import {PwaProvider} from "@/components/pwa-install";

export const metadata:Metadata={
 title:"F.E.K Autopflege | Werkstattverwaltung",
 manifest:"/fek-admin.webmanifest",
 applicationName:"F.E.K Werkstatt",
 appleWebApp:{capable:true,title:"F.E.K Werkstatt",statusBarStyle:"default"},
 icons:{apple:[{url:"/pwa/fek-180.png",sizes:"180x180",type:"image/png"}]}
};
export const viewport:Viewport={themeColor:"#101820"};

export default function AdminLayout({children}:{children:React.ReactNode}){
 return <PwaProvider>{children}</PwaProvider>;
}
