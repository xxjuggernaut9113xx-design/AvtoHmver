#include "decoder.hpp"
#include <cassert>
#include <condition_variable>
#include <iostream>
#include <thread>
namespace fanservice::video {struct AVFormatContext{};struct AVInputFormat{};struct AVDictionary{};}
using namespace fanservice::video;
static std::string opened;static int closes;
static std::mutex gate_lock;static std::condition_variable gate;static bool entered,release_open;
int open_ok(AVFormatContext** out,const char* name,const AVInputFormat*,AVDictionary**){opened=name?name:"";if(out)*out=new AVFormatContext;return 0;}
int open_wait(AVFormatContext** out,const char*,const AVInputFormat*,AVDictionary**){std::unique_lock lock(gate_lock);entered=true;gate.notify_all();gate.wait(lock,[]{return release_open;});if(out)*out=new AVFormatContext;return 0;}
void close_ok(AVFormatContext** value){++closes;delete *value;*value=nullptr;}
int main(){
 assert(valid_session("native-video-123-4")&&!valid_session("video-123"));
 auto u="http://127.0.0.1:8080/0123456789abcdef0123456789abcdef0123456789abcdef/111";assert(!lease(u).empty());assert(lease("http://localhost/x").empty());
 assert(valid_member("fanservice-fixture\\media\\clip.MP4")&&!valid_member("other\\media\\clip.mp4")&&!valid_member("fanservice-x\\media\\..\\x.mp4"));
 const auto root=normalized_path("C:/Game/CockHero/Extracted/");const auto member=normalized_path("C:/Game/CockHero/Extracted/Fanservice-test/media/A.mp4");
 assert(valid_route(member,root,u));
 assert(!valid_route(normalized_path("D:/Game/CockHero/Extracted/fanservice-test/media/A.mp4"),root,u));
 assert(!valid_route(root+"fanservice-test\\media\\..\\video.mp4",root,u));
 Decoder d;Routes r{{member,u}};d.arm(r);AVFormatContext* c{};assert(d.open(open_ok,close_ok,&c,"C:/Game/CockHero/Extracted/Fanservice-test/media/A.mp4",nullptr,nullptr)==0);assert(opened==std::string(u)+"/open/1"&&c&&d.status()==Status::ready);close_ok(&c);
 d.clear();d.arm(r);assert(d.open(open_ok,close_ok,&c,member.c_str(),nullptr,nullptr)==0);assert(opened==std::string(u)+"/open/2"&&c);close_ok(&c);
 opened.clear();assert(d.open(open_ok,close_ok,&c,"C:\\other.mp4",nullptr,nullptr)==0&&opened=="C:\\other.mp4");close_ok(&c);d.clear();assert(d.status()==Status::idle);
 d.arm(r);int result{};std::thread worker([&]{result=d.open(open_wait,close_ok,&c,member.c_str(),nullptr,nullptr);});{std::unique_lock lock(gate_lock);gate.wait(lock,[]{return entered;});}assert(d.status()==Status::opening);d.clear();{std::lock_guard lock(gate_lock);release_open=true;}gate.notify_all();worker.join();assert(result==-1414092869&&c==nullptr&&closes==4&&d.status()==Status::idle);
 std::cout<<"video decoder contract passed\n";
}
