package vn.anhcongviec.app;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.List;

/** Cho app khác đọc đúng file được chia sẻ, và cho app máy ảnh ghi vào file tạm. */
public class FilesProvider extends ContentProvider {
    static final String AUTH = "vn.anhcongviec.app.files";
    static File root(Context c) { return MainActivity.photoRoot(c); }

    static Uri photo(String folder, String file) {
        return new Uri.Builder().scheme("content").authority(AUTH).appendPath("p").appendPath(folder).appendPath(file).build();
    }
    static Uri cache(String file) {
        return new Uri.Builder().scheme("content").authority(AUTH).appendPath("c").appendPath(file).build();
    }
    private File file(Uri u) throws FileNotFoundException {
        List<String> s = u.getPathSegments();
        try {
            if (s.size() == 3 && s.get(0).equals("p")) return new File(new File(root(getContext()), Store.safe(s.get(1))), Store.safe(s.get(2)));
            if (s.size() == 2 && s.get(0).equals("c")) return new File(new File(getContext().getCacheDir(), "share"), Store.safe(s.get(1)));
        } catch (IOException e) { /* rơi xuống dưới */ }
        throw new FileNotFoundException(String.valueOf(u));
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) {
        String p = String.valueOf(u.getLastPathSegment());
        return p.endsWith(".zip") ? "application/zip" : "image/jpeg";
    }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        boolean cam = "may-anh.jpg".equals(u.getLastPathSegment()) && u.getPathSegments().size() == 2;
        if (!cam && !"r".equals(mode)) throw new FileNotFoundException("Chỉ đọc");
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri u, String[] proj, String s, String[] a, String o) {
        File f;
        try { f = file(u); } catch (FileNotFoundException e) { return null; }
        if (proj == null) proj = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(proj, 1);
        Object[] r = new Object[proj.length];
        for (int i = 0; i < proj.length; i++)
            r[i] = OpenableColumns.DISPLAY_NAME.equals(proj[i]) ? f.getName() : OpenableColumns.SIZE.equals(proj[i]) ? (Object) f.length() : null;
        c.addRow(r);
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
