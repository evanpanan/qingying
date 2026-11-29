#include "whisper.h"
#include <algorithm>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include <cstdlib>
#include <cmath>
struct Output {double duration;};
static std::string quote(const char *value){std::string result="\"";for(const unsigned char c:std::string(value)){if(c=='"'||c=='\\'){result+='\\';result+=c;}else if(c=='\n')result+="\\n";else if(c=='\r')result+="\\r";else if(c=='\t')result+="\\t";else if(c>=32)result+=c;}return result+'"';}
static void segments(whisper_context *ctx,whisper_state *,int count,void *data){auto &out=*static_cast<Output*>(data);int total=whisper_full_n_segments(ctx);for(int i=total-count;i<total;i++){double start=whisper_full_get_segment_t0(ctx,i)/100.,end=std::min(out.duration,whisper_full_get_segment_t1(ctx,i)/100.);if(end>start)std::cout<<"{\"row\":{\"start\":"<<start<<",\"end\":"<<end<<",\"text\":"<<quote(whisper_full_get_segment_text(ctx,i))<<"}}"<<std::endl;}}
static void progress(whisper_context *,whisper_state *,int value,void *){std::cout<<"{\"progress\":"<<value<<"}"<<std::endl;}
int main(int argc,char **argv){
 if(argc<4){std::cerr<<"model, PCM and language required\n";return 2;}
 std::ifstream input(argv[2],std::ios::binary|std::ios::ate);if(!input)return 2;auto bytes=input.tellg();if(bytes<=0||bytes%4!=0||bytes>1024LL*1024*1024){std::cerr<<"invalid PCM\n";return 2;}input.seekg(0);std::vector<float> samples(static_cast<size_t>(bytes)/4);if(!input.read(reinterpret_cast<char*>(samples.data()),bytes))return 2;
 if(std::all_of(samples.begin(),samples.end(),[](float value){return std::abs(value)<0.00001f;}))return 0;
 auto context=whisper_context_default_params();context.use_gpu=argc<5||std::string(argv[4])!="cpu";
 auto *ctx=whisper_init_from_file_with_params(argv[1],context);if(!ctx)return 3;
 auto params=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);params.n_threads=4;params.language=argv[3];params.translate=false;params.no_context=true;params.print_progress=false;params.print_realtime=false;params.print_timestamps=false;params.print_special=false;params.greedy.best_of=1;params.suppress_nst=true;
 Output output{samples.size()/16000.};params.new_segment_callback=segments;params.new_segment_callback_user_data=&output;params.progress_callback=progress;
 const int status=whisper_full(ctx,params,samples.data(),static_cast<int>(samples.size()));whisper_free(ctx);return status==0?0:4;
}
