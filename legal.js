/* marks the section being read on the route line and the desk, and keeps the list open on wide screens */
{
  const toc = document.querySelector(".toc"), links = [...toc.querySelectorAll("a")], heads = links.map(a => document.getElementById(a.hash.slice(1))), wide = matchMedia("(min-width: 901px)");
  wide.addEventListener("change", () => { toc.open = wide.matches; });
  toc.addEventListener("click", e => { if (e.target.closest("a") && !wide.matches) toc.open = false; });
  const top = document.getElementById("top"), sheet = document.querySelector(".sheet"), foot = document.querySelector("footer"), cab = document.getElementById("cab"), here = cab.querySelector("b");
  let now = -2;
  const mark = () => {
    top.classList.toggle("solid", sheet.getBoundingClientRect().top < 76); cab.classList.toggle("away", foot.getBoundingClientRect().top < innerHeight - 10);
    let i = -1; Array.from(heads).forEach((h, k) => { if (h.getBoundingClientRect().top < 140) i = k; });
    if (scrollY + innerHeight > document.documentElement.scrollHeight - 4) i = heads.length - 1;
    if (i === now) return; now = i; here.textContent = i < 0 ? document.querySelector("h1").textContent : links[i].textContent;
    links.forEach((a, n) => n === i ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
    if (wide.matches && links[i]) { const a = links[i].offsetTop; if (a < toc.scrollTop + 40 || a > toc.scrollTop + toc.clientHeight - 60) toc.scrollTop = a - toc.clientHeight / 2; }
  };
  addEventListener("scroll", mark, { passive: true }); addEventListener("resize", mark); mark();
}
