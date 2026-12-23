package vn.anhcongviec.app;
import com.sun.net.httpserver.*; import org.json.*; import java.io.*; import java.net.*; import java.nio.file.*; import java.util.*;
/** Chạy giao diện Android trên máy tính với Store thật; vị trí và máy ảnh giả. */
public class Harness {
  static byte[] b(JSONObject a,String k){return a.isNull(k)?null:Base64.getDecoder().decode(a.getString(k));}
  static String s(JSONObject a,String k){return a.isNull(k)?null:a.getString(k);}
  public static void main(String[] v) throws Exception {
    File base=new File(v[0]); final Store st=new Store(new File(base,"Documents/AnhCongViec"),new File(base,"data"),new File(base,"goc"));
    HttpServer h=HttpServer.create(new InetSocketAddress("127.0.0.1",8099),0);
    h.createContext("/",x->{ try{ String[] p=x.getRequestURI().getRawPath().split("/"); for(int i=0;i<p.length;i++)p[i]=URLDecoder.decode(p[i],"UTF-8"); byte[] r; String mt="image/jpeg";
      if(p[1].equals("call")){ JSONObject q=new JSONObject(new String(x.getRequestBody().readAllBytes(),"UTF-8")),a=q.getJSONObject("a"); Object o=null; String err=null;
        try{ switch(q.getString("m")){
          case "init": boolean ok=st.prepare(); o=new JSONObject().put("index",st.loadIndex()).put("storageOk",ok).put("hidden",st.hiddenFromGallery()); break;
          case "saveIndex": st.saveIndex(a.getString("json")); break;
          case "createFolder": o=st.createFolder(a.getString("name")); break;
          case "renameFolder": o=st.renameFolder(a.getString("from"),a.getString("to")); break;
          case "deleteFolder": o=st.deleteFolder(a.getString("name")); break;
          case "savePhoto": o=st.savePhoto(a.getString("id"),a.getString("folder"),a.getString("base"),b(a,"jpg"),b(a,"orig"),b(a,"thumb"),s(a,"oldFolder"),s(a,"oldFile")); break;
          case "movePhoto": o=st.movePhoto(a.getString("from"),a.getString("file"),a.getString("to")); break;
          case "deletePhoto": st.deletePhoto(a.getString("id"),a.getString("folder"),a.getString("file")); break;
          case "missing": { JSONArray out=new JSONArray(); for(Object f:a.getJSONArray("files")){JSONArray g=(JSONArray)f; if(!st.photo(g.getString(1),g.getString(2)).exists())out.put(g.getString(0));} o=out; break; }
          case "zip": { String[] f=a.getJSONArray("files").toList().toArray(new String[0]); st.zip(new File(base,"out.zip"),a.getString("folder"),a.getString("folder"),f,a.getString("csv")); break; }
          case "gallery": { File g=new File(base,"Pictures/"+a.getString("folder")); g.mkdirs(); File t=Store.free(g,a.getString("file").replace(".jpg",""),".jpg"); Files.copy(st.photo(a.getString("folder"),a.getString("file")).toPath(),t.toPath()); if(s(a,"old")!=null)new File(s(a,"old")).delete(); o=t.getPath(); break; }
          case "ungallery": new File(a.getString("uri")).delete(); break;
          case "perm": o=new JSONObject("{camera:true,location:true,precise:true,storage:true}"); break;
          case "geocode": o="Quốc lộ 14, Xã Ia Chim, Tỉnh Quảng Ngãi"; break; } }
        catch(Exception e){ err=String.valueOf(e.getMessage()); }
        r=new JSONObject().put("r",o==null?JSONObject.NULL:o).put("e",err==null?JSONObject.NULL:err).toString().getBytes("UTF-8"); mt="application/json"; }
      else { File f=p[1].equals("app")?new File("web/"+x.getRequestURI().getPath().substring(5)):p[1].equals("photo")?st.photo(p[2],p[3]):p[1].equals("thumb")?st.thumb(p[2]):p[1].equals("orig")?st.original(p[2]):new File(v[1]);
        if(!f.isFile()){x.sendResponseHeaders(404,-1);x.close();return;} r=Files.readAllBytes(f.toPath()); String n=f.getName(); if(n.endsWith("html"))mt="text/html"; if(n.endsWith(".js"))mt="text/javascript"; if(n.endsWith(".css"))mt="text/css"; if(n.endsWith("woff2"))mt="font/woff2"; }
      x.getResponseHeaders().set("Content-Type",mt); x.sendResponseHeaders(200,r.length); x.getResponseBody().write(r); x.close(); }catch(Throwable e){e.printStackTrace();x.close();} });
    h.start(); }
}
