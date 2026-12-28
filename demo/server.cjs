// Read-only storefront preview. No user accounts, orders or payment endpoints.
const http = require('node:http')
const next = require('next')
const {home, categories, items} = require('./catalog.json')
const app = next({dev:false, dir:require('node:path').resolve(__dirname,'../frontend')})
const handle = app.getRequestHandler()

function catalog(path, params, res) {
  function send(data, meta) {
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({success:true,data,meta}))
  }
  if(path === '/categories') return send(categories)
  if(path === '/products/homepage') return send(home)
  if(path.startsWith('/reviews/product/')) return send([])
  const q = (params.get('q') || '').trim().toLowerCase()
  const matches = x => [x.name,x.brandName,x.tags].join(' ').toLowerCase().includes(q)
  if(path === '/products/suggest') return send({
    products:items.filter(matches).slice(0,6),
    categories:categories.filter(matches).slice(0,4),
    brands:home.brands.filter(matches).slice(0,4)
  })
  if(path === '/products') {
    const get = k => params.get(k)
    const list = items.filter(p => matches(p)
      && (!get('category') || p.categoryId.slug === get('category'))
      && (!get('brand') || p.brandName === get('brand'))
      && (!get('minPrice') || p.sellingPrice >= +get('minPrice'))
      && (!get('maxPrice') || p.sellingPrice <= +get('maxPrice'))
      && (!get('minRating') || p.ratingAverage >= +get('minRating'))
      && (get('inStock') !== 'true' || p.stock > 0)
      && (get('flashSale') !== 'true' || p.isFlashSale)
      && (get('trending') !== 'true' || p.isTrending)
      && (get('featured') !== 'true' || p.isFeatured))
    const sort = get('sort')
    const score = p => ({price_asc:-p.sellingPrice,price_desc:p.sellingPrice,
      rating:p.ratingAverage,discount:p.discountPercentage,newest:Date.parse(p.createdAt)})[sort] ?? p.salesCount
    list.sort((a,b)=>score(b)-score(a))
    const page = Math.max(1,parseInt(get('page'),10)||1)
    const totalPages = Math.max(1,Math.ceil(list.length/12))
    return send({items:list.slice((page-1)*12,page*12),facets:{brands:[...new Set(items.map(p=>p.brandName))]}},
      {page,totalPages,total:list.length,limit:12,hasNextPage:page<totalPages,hasPrevPage:page>1})
  }
  const product = items.find(p=>path==='/products/'+p.slug)
  if(product) return send({product,variants:[],related:items.filter(p=>p!==product && p.categoryId.slug===product.categoryId.slug).slice(0,4)})
  res.writeHead(404,{'Content-Type':'application/json'})
  res.end(JSON.stringify({success:false,message:'Unavailable in the storefront demo'}))
}

app.prepare().then(()=>http.createServer((req,res)=>{
  const url = new URL('http://localhost'+req.url)
  const path = url.pathname
  if(!['HEAD','GET'].includes(req.method)) return res.writeHead(405).end()
  if(path.startsWith('/api/v1/')) return catalog(path.slice(7),url.searchParams,res)
  if(!/^\/(?:$|_next\/|products\/?$|product\/|cart\/?$|favicon.ico$|robots.txt$)/.test(path))
    return res.writeHead(302,{Location:'/'}).end()
  return handle(req,res)
}).listen(Number(process.env.PORT)||3012,'0.0.0.0'))
