package vn.anhcongviec.app;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.*;

/** Đọc ghi file, không phụ thuộc Android để thử được trên máy tính. */
class Store {
    final File root;      // Documents/AnhCongViec
    final File data;      // bộ nhớ riêng của app: danh mục, ảnh thu nhỏ
    final File originals; // ảnh chưa in chữ

    Store(File root, File data, File originals) {
        this.root = root; this.data = data; this.originals = originals;
        new File(data, "thumb").mkdirs();
        originals.mkdirs();
    }

    /** Tạo thư mục gốc, chặn thư viện ảnh quét vào, và thử ghi thật. */
    boolean prepare() {
        try {
            root.mkdirs();
            File no = new File(root, ".nomedia");
            if (!no.exists()) no.createNewFile();
            File t = new File(root, "thu-" + System.nanoTime() + ".jpg");
            write(t, new byte[]{1});
            boolean ok = read(t).length == 1;
            return t.delete() && ok;
        } catch (IOException e) { return false; }
    }
    boolean hiddenFromGallery() { return new File(root, ".nomedia").exists(); }

    static String safe(String s) throws IOException {
        if (s == null || s.isEmpty() || s.equals(".") || s.equals("..") || s.indexOf('/') >= 0
                || s.indexOf('\\') >= 0 || s.indexOf('\0') >= 0) throw new IOException("Tên không hợp lệ");
        return s;
    }
    File folder(String f) throws IOException { return new File(root, safe(f)); }
    File photo(String f, String n) throws IOException { return new File(folder(f), safe(n)); }
    File thumb(String id) throws IOException { return new File(data, "thumb/" + safe(id) + ".jpg"); }
    File original(String id) throws IOException { return new File(originals, safe(id) + ".jpg"); }

    String loadIndex() throws IOException {
        File f = new File(data, "index.json"), b = new File(data, "index.bak");
        if (f.length() > 0) return new String(read(f), StandardCharsets.UTF_8);
        if (b.length() > 0) return new String(read(b), StandardCharsets.UTF_8);
        return "";
    }
    void saveIndex(String s) throws IOException {
        File f = new File(data, "index.json"), b = new File(data, "index.bak"), t = new File(data, "index.tmp");
        write(t, s.getBytes(StandardCharsets.UTF_8));
        if (f.exists()) { b.delete(); f.renameTo(b); }
        if (!t.renameTo(f)) throw new IOException("Không ghi được danh mục");
    }

    /** Trả về tên thư mục thật đã tạo (thêm số nếu trùng). */
    String createFolder(String want) throws IOException {
        File d = free(root, safe(want), "");
        if (!d.mkdirs()) throw new IOException("Không tạo được thư mục");
        return d.getName();
    }
    String renameFolder(String from, String want) throws IOException {
        File a = folder(from);
        if (from.equals(want)) return from;
        // Bộ nhớ dùng chung không phân biệt hoa thường: đổi qua tên tạm
        if (from.equalsIgnoreCase(want)) {
            File t = free(root, want + " tam", "");
            if (!a.renameTo(t)) throw new IOException("Không đổi được tên thư mục");
            File d = folder(want);
            return t.renameTo(d) ? d.getName() : t.getName();
        }
        File d = free(root, safe(want), "");
        if (!a.exists()) { if (!d.mkdirs()) throw new IOException("Không tạo được thư mục"); return d.getName(); }
        if (!a.renameTo(d)) throw new IOException("Không đổi được tên thư mục");
        return d.getName();
    }
    /** Chỉ xóa khi thư mục trống, để không bao giờ xóa nhầm file lạ. */
    boolean deleteFolder(String f) throws IOException { return folder(f).delete(); }

    static File free(File dir, String base, String ext) {
        File f = new File(dir, base + ext);
        for (int i = 2; f.exists(); i++) f = new File(dir, base + (ext.isEmpty() ? " " : "_") + i + ext);
        return f;
    }

    /** base: tên file không có đuôi. oldFolder/oldFile: bản cũ cần thay, có thể null. */
    String savePhoto(String id, String folder, String base, byte[] jpg, byte[] orig, byte[] thumb,
                     String oldFolder, String oldFile) throws IOException {
        File dir = folder(folder);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Không mở được thư mục dự án");
        File out = free(dir, safe(base), ".jpg");
        write(out, jpg);
        if (thumb != null) write(thumb(id), thumb);
        if (orig != null) write(original(id), orig);
        if (oldFile != null && !oldFile.isEmpty()) {
            File old = photo(oldFolder, oldFile);
            if (old.delete() && old.getParentFile().equals(dir) && old.getName().equals(base + ".jpg") && out.renameTo(old)) out = old;
        }
        return out.getName();
    }
    String movePhoto(String from, String file, String to) throws IOException {
        File a = photo(from, file), dir = folder(to);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Không mở được thư mục dự án");
        String base = file.endsWith(".jpg") ? file.substring(0, file.length() - 4) : file;
        File b = free(dir, base, ".jpg");
        if (!a.renameTo(b)) throw new IOException("Không chuyển được ảnh");
        return b.getName();
    }
    void deletePhoto(String id, String folder, String file) throws IOException {
        File f = photo(folder, file);
        if (f.exists() && !f.delete()) throw new IOException("Không xóa được ảnh");
        thumb(id).delete(); original(id).delete();
    }

    void zip(File out, String top, String folder, String[] files, String csv) throws IOException {
        ZipOutputStream z = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(out)));
        try {
            z.setLevel(Deflater.NO_COMPRESSION);
            for (String n : files) {
                File f = photo(folder, n);
                if (!f.exists()) continue;
                z.putNextEntry(new ZipEntry(top + "/" + n));
                InputStream in = new FileInputStream(f);
                try { copy(in, z); } finally { in.close(); }
                z.closeEntry();
            }
            z.putNextEntry(new ZipEntry(top + "/danh-sach.csv"));
            z.write(csv.getBytes(StandardCharsets.UTF_16LE)); // Excel đọc đúng tiếng Việt
            z.closeEntry();
        } finally { z.close(); }
    }

    static void copy(InputStream in, OutputStream o) throws IOException {
        byte[] b = new byte[65536]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
    }
    static void write(File f, byte[] b) throws IOException {
        FileOutputStream o = new FileOutputStream(f);
        try { o.write(b); o.getFD().sync(); } finally { o.close(); }
    }
    static byte[] read(File f) throws IOException {
        FileInputStream in = new FileInputStream(f);
        try { ByteArrayOutputStream o = new ByteArrayOutputStream(); copy(in, o); return o.toByteArray(); }
        finally { in.close(); }
    }
}
