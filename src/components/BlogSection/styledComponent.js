import styled from "styled-components";

export const StyledBlogSection = styled.div`
  width: 100%;

  .blog-main-container {
    position: relative;
    width: 100%;
    display: flex;
    background-color: white;
    justify-content: center;
    flex-direction: column;
    align-items: center;
    padding-top: 20px;
    padding-bottom: 50px;
  }

  .background {
    width: 40%;
    position: absolute;
    top: 0;
    left: 50%;
    height: 100%;
    z-index: 3;
  }

  .content-con {
    position: relative;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    column-gap: 40px;
    background-image: url(../../images/svgfiles/dog_blog_bg.svg);
    background-repeat: no-repeat;
    background-size: contain;
  }
  .text-con {
    padding: 0px 50px;
    width: 45%;
    display: flex;
    flex-direction: column;
    row-gap: 0px;
    justify-content: center;
    font-weight: bolder;
  }

  .content-img {
    width: 50%;
  }

  .content-img img {
    width: 100%;
  }

  .blog-btn {
    margin-top: 30px;
    width: fit-content;
    padding: 10px 10px;
    background-color: #f06a8a;
    color: white;
    text-align: center;
    font-size: 18px;
    text-decoration: none;
    border-radius: 10px;

    transition: all 0.3 ease;
  }

  .small-heading {
    color: #ffcc42;
    font-size: 2rem;
    font-weight: 900;
  }

  .big-heading {
    color: #5b6770;
    font-weight: 900;
    font-size: 3rem;
  }
  .paragraph {
    line-height: 1.6;
    font-size: 1.2rem;
  }

  /* Cards wrap on wide screens and become a horizontal scroll row on phones (see the 650px rule). No fixed
     min-width: it was wider than the screen and the page's overflow-x: hidden clipped the outer cards. */
  .card-con {
    display: flex;
    flex-direction: row;
    width: 100%;
    box-sizing: border-box;
    padding: 0 20px;
    justify-content: center;
    align-items: center;
    column-gap: 40px;
    row-gap: 30px;
    margin-top: 50px;
    margin-bottom: 50px;
    flex-wrap: wrap;
  }
  .card {
    position: relative;
    width: 270px;
    height: 283px;
    display: flex;
    flex-direction: column;
    box-shadow: 0 0 7px 0 rgba(0, 0, 0, 0.25);
    font-style: normal;
    text-decoration: none;
    position: relative;
    overflow: hidden;
    border-radius: 40px;
  }

  .card-img {
    position: absolute;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 40px;
  }

  .card-img img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    overflow: hidden;
    border-radius: 40px;
  }

  .card-text {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: block;
    width: 100%;
    height: fit-content;
    background-color: rgba(255, 255, 255, 0.78);
    font-size: 1.3rem;
    line-height: 1.2;
    padding: 20px 10px;
    text-align: center;
    word-wrap: break-word;
    color: #5b6770;
    font-weight: 500;
    font-family: brandon-grotesque, Helvetica Neue, Arial, sans-serif;
  }

  @media (max-width: 1250px) {
    .content-con {
      /* flex-direction: column; */
    }
    .card-con {
      column-gap: 24px;
    }
  }

  @media (max-width: 800px) {
    .content-img {
      width: 90%;
      align-self: flex-end;
    }
    .text-con {
      width: 85%;
      order: 2;
    }
    .content-con {
      flex-direction: column;
      width: 100%;
      min-width: 100px;
      background-image: none;
    }
  }

  @media (max-width: 650px) {
    .paragraph {
      margin-top: 20px;
      font-size: 1rem;
      font-weight: 500;
    }
    .small-heading {
      font-size: 2rem;
    }
    .big-heading {
      line-height: 1;
      font-size: 3rem;
    }

    .blog-main-container {
      margin-top: 0;
    }

    /* Phones: one swipeable row with a visible scrollbar (cards used to be hidden here). */
    .card-con {
      flex-wrap: nowrap;
      justify-content: flex-start;
      overflow-x: auto;
      column-gap: 16px;
      margin-top: 30px;
      margin-bottom: 30px;
      padding-bottom: 12px;
      scroll-snap-type: x mandatory;
      scrollbar-width: thin;
      scrollbar-color: #94a3b8 transparent;

      &::-webkit-scrollbar {
        height: 8px;
      }
      &::-webkit-scrollbar-thumb {
        background: #94a3b8;
        border-radius: 999px;
      }
    }

    .card {
      flex: 0 0 75%;
      max-width: 260px;
      height: 240px;
      border-radius: 28px;
      scroll-snap-align: start;
    }

    .card-img,
    .card-img img {
      border-radius: 28px;
    }

    .card-text {
      font-size: 1.05rem;
      padding: 14px 10px;
    }
  }

  @media (max-width: 500px) {
    .text-con {
      width: 100%;
      padding: 0 20px;
    }
  }
`;
