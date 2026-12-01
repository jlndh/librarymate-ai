import fs from "node:fs";
import path from "node:path";

const GENRE_QUERIES = [
  // 1. Văn học & Tiểu thuyết
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "Nhà Giả Kim Paulo Coelho", fallbackIsbn: "9780062315007" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "Rừng Na Uy Haruki Murakami", fallbackIsbn: "9780375704024" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "1984 George Orwell", fallbackIsbn: "9780451524935" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "To Kill a Mockingbird Harper Lee", fallbackIsbn: "9780061120084" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "The Great Gatsby F. Scott Fitzgerald", fallbackIsbn: "9780743273565" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "Pride and Prejudice Jane Austen", fallbackIsbn: "9780141439518" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "Mắt Biếc Nguyễn Nhật Ánh", fallbackIsbn: "9786041141230" },
  { category: "Văn học & Tiểu thuyết", shelf_id: "F1-A1", q: "Không Gia Đình Hector Malot", fallbackIsbn: "9782013227735" },

  // 2. Trinh thám & Bí ẩn
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "Murder on the Orient Express Agatha Christie", fallbackIsbn: "9780062693662" },
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "The Adventures of Sherlock Holmes Arthur Conan Doyle", fallbackIsbn: "9780140439076" },
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "The Da Vinci Code Dan Brown", fallbackIsbn: "9780307474278" },
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "Gone Girl Gillian Flynn", fallbackIsbn: "9780307588371" },
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "The Silence of the Lambs Thomas Harris", fallbackIsbn: "9780312924584" },
  { category: "Trinh thám & Kinh dị", shelf_id: "F1-A2", q: "Phía Sau Nghi Can X Higashino Keigo", fallbackIsbn: "9781250002709" },

  // 3. Viễn tưởng & Giả tưởng (Sci-Fi & Fantasy)
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "Dune Frank Herbert", fallbackIsbn: "9780441172719" },
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "The Hobbit J.R.R. Tolkien", fallbackIsbn: "9780547928227" },
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "Harry Potter and the Sorcerer's Stone J.K. Rowling", fallbackIsbn: "9780590353427" },
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "The Three-Body Problem Cixin Liu", fallbackIsbn: "9780765382030" },
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "Fahrenheit 451 Ray Bradbury", fallbackIsbn: "9781451673319" },
  { category: "Viễn tưởng & Giả tưởng", shelf_id: "F1-A3", q: "Foundation Isaac Asimov", fallbackIsbn: "9780553293357" },

  // 4. Thiếu nhi & Tuổi mới lớn
  { category: "Thiếu nhi & Tuổi trẻ", shelf_id: "F1-A4", q: "The Little Prince Antoine de Saint-Exupery", fallbackIsbn: "9780156012195" },
  { category: "Thiếu nhi & Tuổi trẻ", shelf_id: "F1-A4", q: "Dế Mèn Phiêu Lưu Ký Tô Hoài", fallbackIsbn: "9786042138376" },
  { category: "Thiếu nhi & Tuổi trẻ", shelf_id: "F1-A4", q: "Alice's Adventures in Wonderland Lewis Carroll", fallbackIsbn: "9780141439761" },
  { category: "Thiếu nhi & Tuổi trẻ", shelf_id: "F1-A4", q: "Charlotte's Web E.B. White", fallbackIsbn: "9780064400558" },
  { category: "Thiếu nhi & Tuổi trẻ", shelf_id: "F1-A4", q: "Totto-chan Bên Cửa Sổ Tetsuko Kuroyanagi", fallbackIsbn: "9781568364506" },

  // 5. Tâm lý & Kỹ năng sống
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "Atomic Habits James Clear", fallbackIsbn: "9780735211292" },
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "Thinking, Fast and Slow Daniel Kahneman", fallbackIsbn: "9780374533557" },
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "Man's Search for Meaning Viktor Frankl", fallbackIsbn: "9780807014295" },
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "How to Win Friends and Influence People Dale Carnegie", fallbackIsbn: "9780671027032" },
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "Deep Work Cal Newport", fallbackIsbn: "9781455586691" },
  { category: "Tâm lý & Kỹ năng sống", shelf_id: "F2-B1", q: "Hiểu Về Trái Tim Minh Niệm", fallbackIsbn: "9786045893128" },

  // 6. Kinh doanh & Tài chính
  { category: "Kinh doanh & Tài chính", shelf_id: "F2-B2", q: "The Psychology of Money Morgan Housel", fallbackIsbn: "9780857197689" },
  { category: "Kinh doanh & Tài chính", shelf_id: "F2-B2", q: "Zero to One Peter Thiel", fallbackIsbn: "9780804139298" },
  { category: "Kinh doanh & Tài chính", shelf_id: "F2-B2", q: "Good to Great Jim Collins", fallbackIsbn: "9780066620992" },
  { category: "Kinh doanh & Tài chính", shelf_id: "F2-B2", q: "The Intelligent Investor Benjamin Graham", fallbackIsbn: "9780060555665" },
  { category: "Kinh doanh & Tài chính", shelf_id: "F2-B2", q: "Shoe Dog Phil Knight", fallbackIsbn: "9781501135910" },

  // 7. Lịch sử & Tiểu sử
  { category: "Lịch sử & Tiểu sử", shelf_id: "F2-B3", q: "Sapiens A Brief History of Humankind Yuval Noah Harari", fallbackIsbn: "9780062316097" },
  { category: "Lịch sử & Tiểu sử", shelf_id: "F2-B3", q: "Steve Jobs Walter Isaacson", fallbackIsbn: "9781451648539" },
  { category: "Lịch sử & Tiểu sử", shelf_id: "F2-B3", q: "Educated Tara Westover", fallbackIsbn: "9780399590504" },
  { category: "Lịch sử & Tiểu sử", shelf_id: "F2-B3", q: "The Diary of a Young Girl Anne Frank", fallbackIsbn: "9780553296983" },
  { category: "Lịch sử & Tiểu sử", shelf_id: "F2-B3", q: "Guns Germs and Steel Jared Diamond", fallbackIsbn: "9780393317558" },

  // 8. Khoa học, Công nghệ & AI
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C1", q: "A Brief History of Time Stephen Hawking", fallbackIsbn: "9780553380163" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C1", q: "Cosmos Carl Sagan", fallbackIsbn: "9780345539434" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C2", q: "Clean Code Robert C. Martin", fallbackIsbn: "9780132350884" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C2", q: "Designing Data-Intensive Applications Martin Kleppmann", fallbackIsbn: "9781449373320" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C3", q: "Grokking Algorithms Aditya Bhargava", fallbackIsbn: "9781617292231" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C3", q: "Hands-On Machine Learning Aurélien Géron", fallbackIsbn: "9781098125974" },
  { category: "Khoa học & Công nghệ", shelf_id: "F3-C3", q: "Artificial Intelligence A Modern Approach Stuart Russell", fallbackIsbn: "9780134610993" },
];

async function fetchOneBook(entry, idx) {
  let title = entry.q;
  let author = "Tác giả";
  let publisher = "NXB Thế Giới / Penguin Random House";
  let publish_year = 2022;
  let pages = 320;
  let isbn = entry.fallbackIsbn;
  let summary = "";
  let cover_url = `https://covers.openlibrary.org/b/isbn/${entry.fallbackIsbn}-L.jpg`;
  let language = /[àáạảãăắằẳẵặâấầẩẫậđèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹ]/i.test(entry.q)
    ? "Tiếng Việt"
    : "Đa ngôn ngữ (Việt / Anh)";

  try {
    // 1. Query Open Library Search API first (great covers + open metadata)
    const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(
      entry.q
    )}&limit=3&fields=key,title,author_name,first_publish_year,cover_i,isbn,number_of_pages_median,publisher,subject`;
    const olRes = await fetch(olUrl, {
      headers: { "User-Agent": "LibraryMateAI/1.0 (Educational Library App)" },
    });

    if (olRes.ok) {
      const olJson = await olRes.json();
      const doc = (olJson.docs || []).find((d) => d.cover_i) || olJson.docs?.[0];
      if (doc) {
        title = doc.title || title;
        author = doc.author_name?.[0] || author;
        publish_year = doc.first_publish_year || publish_year;
        pages = doc.number_of_pages_median || pages;
        publisher = doc.publisher?.[0] || publisher;
        if (doc.isbn?.[0]) isbn = doc.isbn[0];
        if (doc.cover_i) {
          cover_url = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
        }

        // Fetch work description from Open Library Work endpoint
        if (doc.key) {
          const wRes = await fetch(`https://openlibrary.org${doc.key}.json`);
          if (wRes.ok) {
            const wJson = await wRes.json();
            if (typeof wJson.description === "string") {
              summary = wJson.description;
            } else if (wJson.description?.value) {
              summary = wJson.description.value;
            }
          }
        }
      }
    }

    // 2. Also enrich via Google Books API if summary or Vietnamese edition info is better
    const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
      entry.q
    )}&maxResults=2`;
    const gbRes = await fetch(gbUrl);
    if (gbRes.ok) {
      const gbJson = await gbRes.json();
      const item =
        (gbJson.items || []).find((it) => it.volumeInfo?.imageLinks?.thumbnail) ||
        gbJson.items?.[0];
      const info = item?.volumeInfo;
      if (info) {
        if (!summary && info.description) {
          summary = info.description;
        }
        // If Vietnamese query matched a Vietnamese title on Google Books, keep Vietnamese title & description!
        if (language === "Tiếng Việt" && info.title) {
          title = info.title;
          if (info.authors?.length) author = info.authors.join(", ");
          if (info.description) summary = info.description;
        }
        if (!cover_url && info.imageLinks?.thumbnail) {
          cover_url = info.imageLinks.thumbnail
            .replace("http://", "https://")
            .replace("&edge=curl", "");
        }
        if (info.pageCount && pages === 320) pages = info.pageCount;
      }
    }
  } catch (e) {
    console.warn("Warn fetching", entry.q, e.message);
  }

  // Clean up markdown links/artifacts in Open Library descriptions
  summary = (summary || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/----------[\s\S]*/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!summary || summary.length < 30) {
    summary = `Tác phẩm nổi bật thuộc thể loại ${entry.category} của tác giả ${author}, nằm trong danh mục sách được độc giả tìm đọc và mượn nhiều nhất tại thư viện.`;
  }
  if (summary.length > 550) {
    summary = summary.slice(0, 547) + "...";
  }

  return {
    id: `bk-${String(idx + 1).padStart(2, "0")}`,
    isbn: `${isbn}-${idx + 1}`,
    title,
    author,
    publisher,
    publish_year,
    language,
    pages,
    category: entry.category,
    shelf_id: entry.shelf_id,
    course_codes: entry.category.split(" ")[0].toUpperCase() + `-${100 + idx}`,
    cover_url,
    rating: Number((4.5 + (idx % 5) * 0.1).toFixed(1)),
    summary,
    keywords: `${entry.q} ${title} ${author} ${entry.category}`,
  };
}

async function main() {
  console.log(`Fetching ${GENRE_QUERIES.length} books from Open Library & Google Books...`);
  const results = [];
  // Fetch in small batches of 6 to be polite & fast
  for (let i = 0; i < GENRE_QUERIES.length; i += 6) {
    const chunk = GENRE_QUERIES.slice(i, i + 6);
    const batchRes = await Promise.all(
      chunk.map((item, j) => fetchOneBook(item, i + j))
    );
    results.push(...batchRes);
    console.log(`Fetched ${results.length}/${GENRE_QUERIES.length}...`);
  }

  const outPath = path.join(process.cwd(), "src", "lib", "real-books-catalog.json");
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), "utf8");
  console.log(`Saved ${results.length} books to ${outPath}`);
}

main();
