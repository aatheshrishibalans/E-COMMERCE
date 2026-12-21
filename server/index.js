import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { z } from 'zod';
import { catalog } from './catalog.js';

const app = express();
const port = Number(process.env.PORT || 4000);
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));

const productSchema = new mongoose.Schema({
  sku: { type:String, required:true, unique:true }, name:{type:String,required:true}, category:{type:String,required:true,index:true},
  price:{type:Number,required:true,min:0}, oldPrice:{type:Number,required:true,min:0}, rating:{type:Number,default:0,min:0,max:5}, reviews:{type:Number,default:0,min:0},
  badge:String, image:String, color:String, description:String, specifications:[String], material:String, dimensions:String, care:String, warranty:String, highlights:[String], stock:{type:Number,required:true,min:0,default:0}
}, { timestamps:true });
const Product = mongoose.model('Product', productSchema);
const cartSchema = new mongoose.Schema({ cartId:{type:String,required:true,unique:true}, items:[{product:{type:mongoose.Schema.Types.ObjectId,ref:'Product',required:true},quantity:{type:Number,min:1,required:true}}] },{timestamps:true});
const Cart = mongoose.model('Cart',cartSchema);
const orderSchema = new mongoose.Schema({ orderNumber:{type:String,unique:true},email:{type:String,required:true,lowercase:true,trim:true},items:[{sku:String,name:String,quantity:Number,unitPrice:Number}],subtotal:{type:Number,required:true},status:{type:String,default:'placed'},shippingAddress:{type:String,required:true} },{timestamps:true});
const Order = mongoose.model('Order',orderSchema);

const idSchema=z.string().regex(/^[a-f\d]{24}$/i,'Invalid identifier');
const cartIdSchema=z.string().min(8).max(80).regex(/^[a-zA-Z0-9_-]+$/);
const sendError=(res,status,message)=>res.status(status).json({error:{message}});
app.get('/api/health',(_req,res)=>res.json({status:'ok',database:mongoose.connection.readyState===1?'connected':'disconnected'}));
app.get('/api/products',async(req,res,next)=>{try{
  const schema=z.object({q:z.string().optional(),category:z.string().optional(),sort:z.enum(['price-asc','price-desc','rating','discount']).optional()});
  const query=schema.parse(req.query);const filter={};if(query.category&&query.category!=='All')filter.category=query.category;
  if(query.q)filter.$or=[{name:{$regex:query.q,$options:'i'}},{category:{$regex:query.q,$options:'i'}},{description:{$regex:query.q,$options:'i'}},{color:{$regex:query.q,$options:'i'}}];
  const sort=query.sort==='price-asc'?{price:1}:query.sort==='price-desc'?{price:-1}:query.sort==='rating'?{rating:-1}:{createdAt:-1};
  let products=await Product.find(filter).sort(sort).lean();if(query.sort==='discount')products.sort((a,b)=>(b.oldPrice-b.price)-(a.oldPrice-a.price));res.json({data:products});
}catch(e){next(e)}});
app.get('/api/products/:id',async(req,res,next)=>{try{const parsed=idSchema.safeParse(req.params.id);if(!parsed.success)return sendError(res,400,'Invalid product id');const product=await Product.findById(parsed.data).lean();if(!product)return sendError(res,404,'Product not found');res.json({data:product});}catch(e){next(e)}});
app.get('/api/cart/:cartId',async(req,res,next)=>{try{const parsed=cartIdSchema.safeParse(req.params.cartId);if(!parsed.success)return sendError(res,400,'Invalid cart id');const cart=await Cart.findOne({cartId:parsed.data}).populate('items.product').lean();res.json({data:cart||{cartId:parsed.data,items:[]}});}catch(e){next(e)}});
app.put('/api/cart/:cartId',async(req,res,next)=>{try{const parsedId=cartIdSchema.safeParse(req.params.cartId);if(!parsedId.success)return sendError(res,400,'Invalid cart id');const parsed=z.object({items:z.array(z.object({productId:idSchema,quantity:z.number().int().min(0).max(99)})).max(50)}).safeParse(req.body);if(!parsed.success)return sendError(res,400,'Cart items are invalid');
  const ids=parsed.data.items.filter(i=>i.quantity>0);const products=await Product.find({_id:{$in:ids.map(i=>i.productId)}});if(products.length!==ids.length)return sendError(res,400,'One or more products are unavailable');
  for(const item of ids){const product=products.find(p=>p.id===item.productId);if(item.quantity>product.stock)return sendError(res,409,`${product.name} has only ${product.stock} in stock`)}
  const cart=await Cart.findOneAndUpdate({cartId:parsedId.data},{cartId:parsedId.data,items:ids.map(i=>({product:i.productId,quantity:i.quantity}))},{upsert:true,new:true,runValidators:true}).populate('items.product');res.json({data:cart});
}catch(e){next(e)}});
app.post('/api/orders',async(req,res,next)=>{const reserved=[];try{const parsed=z.object({cartId:cartIdSchema,email:z.string().email().max(254),shippingAddress:z.string().min(8).max(500)}).safeParse(req.body);if(!parsed.success)return sendError(res,400,'Provide a valid email, address, and cart');const cart=await Cart.findOne({cartId:parsed.data.cartId}).populate('items.product');if(!cart||!cart.items.length)return sendError(res,400,'Your cart is empty');let subtotal=0;const items=[];
  for(const line of cart.items){const current=await Product.findOneAndUpdate({_id:line.product._id,stock:{$gte:line.quantity}},{$inc:{stock:-line.quantity}},{new:true});if(!current)throw Object.assign(new Error(`${line.product.name} is no longer available in that quantity`),{status:409});reserved.push({id:current._id,quantity:line.quantity});subtotal+=current.price*line.quantity;items.push({sku:current.sku,name:current.name,quantity:line.quantity,unitPrice:current.price});}
  const order=await Order.create({orderNumber:`FF-${Date.now().toString(36).toUpperCase()}`,email:parsed.data.email,shippingAddress:parsed.data.shippingAddress,items,subtotal});cart.items=[];await cart.save();res.status(201).json({data:order});
}catch(e){await Promise.all(reserved.map(r=>Product.updateOne({_id:r.id},{$inc:{stock:r.quantity}})));next(e)}});
app.get('/api/orders/:orderNumber',async(req,res,next)=>{try{const order=await Order.findOne({orderNumber:req.params.orderNumber}).lean();if(!order)return sendError(res,404,'Order not found');res.json({data:order});}catch(e){next(e)}});

app.use((err,_req,res,_next)=>{if(err instanceof z.ZodError)return sendError(res,400,'Invalid request parameters');if(err.name==='MongoServerSelectionError')return sendError(res,503,'Cannot connect to MongoDB. Check that its Windows service is running.');console.error(err);sendError(res,err.status||500,err.status?err.message:'Unexpected server error');});

async function start(){await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/field_and_form');await Product.bulkWrite(catalog.map(p=>{const details={material:p.material,dimensions:p.dimensions,care:p.care,warranty:p.warranty,highlights:p.highlights};const initial={...p};for(const key of Object.keys(details))delete initial[key];return{updateOne:{filter:{sku:p.sku},update:{$setOnInsert:initial,$set:details},upsert:true}}}));app.listen(port,()=>console.log(`Field & Form API listening at http://localhost:${port}`));}
start().catch(err=>{console.error('API startup failed:',err.message);process.exit(1)});
