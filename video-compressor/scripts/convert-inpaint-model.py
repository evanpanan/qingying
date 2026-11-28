"""Build-time conversion only. No Python or PyTorch is bundled in LightVid."""
import sys,json,hashlib,tempfile,shutil
from pathlib import Path
import numpy as np,torch,onnx,coremltools as ct
from onnx import numpy_helper
from migan_inference import Generator
source=Path(sys.argv[1]);destination=Path(sys.argv[2]);source_hash='593eba0b7e04730f1b61c0a3cbca68d97d8d6a7ff5c6a44a7b9d7fcd880fc5ae'
assert hashlib.sha256(source.read_bytes()).hexdigest()==source_hash,'MI-GAN source checksum mismatch'
graph=onnx.load(str(source));weights={x.name.removeprefix('model.'):torch.from_numpy(numpy_helper.to_array(x).copy()) for x in graph.graph.initializer};net=Generator(resolution=512).eval();state=net.state_dict();missing=net.load_state_dict({k:v for k,v in weights.items() if k in state},strict=False).missing_keys
assert all(k.endswith(('noise_strength','noise_const')) for k in missing)
# ONNX folds each learned noise_strength*noise_const into a 2D Add initializer.
# Restore those exact constants; do not introduce random noise or alter weights.
noise=[torch.from_numpy(numpy_helper.to_array(x).copy()) for x in graph.graph.initializer if len(x.dims)==2 and x.dims[0]==x.dims[1] and x.dims[0]>=8]
assert len(noise)==14
for i,res in enumerate([8,16,32,64,128,256,512]):
 for c in [1,2]:
  layer=getattr(getattr(net.synthesis,f'b{res}'),f'conv{c}');assert tuple(noise[i*2+c-1].shape)==(res,res);layer.noise_const.copy_(noise[i*2+c-1]);layer.noise_strength.data.fill_(1)
torch.set_num_threads(4);rng=np.random.default_rng(42);sample=rng.uniform(-1,1,(1,4,512,512)).astype(np.float32);sample[:,0]=(sample[:,0]>0).astype(np.float32)-.5;x=torch.from_numpy(sample)
traced=torch.jit.trace(net,x);model=ct.convert(traced,inputs=[ct.TensorType(name='input',shape=x.shape,dtype=np.float32)],outputs=[ct.TensorType(name='output',dtype=np.float32)],convert_to='mlprogram',minimum_deployment_target=ct.target.macOS12,compute_precision=ct.precision.FLOAT16)
temporary=Path(tempfile.mkdtemp(prefix='lightvid-coreml-'))/'MI-GAN.mlpackage'
model.save(str(temporary))
with torch.no_grad():expected=net(x).numpy()
actual=model.predict({'input':sample})['output'];delta=np.abs(actual-expected);mae=float(delta.mean());p99=float(np.quantile(delta,.99));assert mae<.02 and p99<.1,f'Converted model fidelity failed: {mae}, {p99}'
shutil.rmtree(destination,ignore_errors=True);shutil.move(str(temporary),str(destination));temporary.parent.rmdir()
weights_file=destination/'Data/com.apple.CoreML/weights/weight.bin';manifest={'formatVersion':1,'sourceHash':source_hash,'revision':'406830d0fa60666da0071c342ad2fbc8f30c5c64','weightHash':hashlib.sha256(weights_file.read_bytes()).hexdigest(),'fp16MeanError':mae,'fp16P99Error':p99,'torchVersion':torch.__version__,'coremltoolsVersion':ct.__version__}
(destination.parent/'MI-GAN.manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print('MI-GAN conversion and fidelity PASS',mae,p99)
